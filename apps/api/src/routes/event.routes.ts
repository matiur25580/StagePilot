import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate } from '../middleware/authenticate.js';
import { loadOrganizationMembership, requireOrganizationPermission } from '../middleware/organization-access.js';
import { Event, EVENT_STATUSES, EVENT_TYPES } from '../models/event.model.js';
import { Venue } from '../models/venue.model.js';
import { Facility } from '../models/facility.model.js';
import { recordAuditEvent } from '../services/audit.service.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';

export const eventRouter = Router();
eventRouter.use(authenticate);

const codeSchema = z.string().trim().min(2).max(32).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const eventFieldsSchema = z.object({
  venueId: z.string().regex(/^[a-f0-9]{24}$/i),
  facilityId: z.string().regex(/^[a-f0-9]{24}$/i).nullable().optional(),
  name: z.string().trim().min(3).max(160),
  code: codeSchema,
  type: z.enum(EVENT_TYPES),
  description: z.string().trim().max(2000).optional(),
  startAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }),
  timezone: z.string().trim().min(1).max(80).optional(),
  expectedAttendance: z.number().int().min(0).max(1_000_000).default(0),
}).strict();
const eventInputSchema = eventFieldsSchema.superRefine((value, context) => {
  if (new Date(value.startAt).getTime() >= new Date(value.endAt).getTime()) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['endAt'], message: 'Event end must be later than event start.' });
  }
});
const updateEventSchema = eventFieldsSchema.partial().refine(value => Object.keys(value).length > 0, { message: 'At least one event field must be supplied.' }).superRefine((value, context) => {
  if (value.startAt && value.endAt && new Date(value.startAt).getTime() >= new Date(value.endAt).getTime()) context.addIssue({ code: z.ZodIssueCode.custom, path: ['endAt'], message: 'Event end must be later than event start.' });
});
const statusSchema = z.object({
  status: z.enum(EVENT_STATUSES),
  reason: z.string().trim().max(500).optional(),
}).strict();
const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  status: z.enum(EVENT_STATUSES).optional(),
  venueId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  sort: z.enum(['name', 'startAt', 'createdAt', 'updatedAt']).default('startAt'),
  order: z.enum(['asc', 'desc']).default('asc'),
});

const activeScheduleStatuses = ['planned', 'confirmed', 'in_progress'];
const allowedTransitions: Record<string, string[]> = {
  draft: ['planned', 'cancelled'],
  planned: ['draft', 'confirmed', 'cancelled'],
  confirmed: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

function duplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}
function routeParam(value: string | string[] | undefined): string { return typeof value === 'string' ? value : ''; }
function validateObjectId(value: string, label: string) {
  if (!mongoose.isValidObjectId(value)) throw new HttpError(400, `INVALID_${label.toUpperCase()}_ID`, `The ${label} identifier is invalid.`);
}
function pageMeta(page: number, limit: number, total: number) {
  return { page, limit, total, pages: Math.ceil(total / limit) };
}
async function findVenue(organizationId: string, venueId: string) {
  validateObjectId(venueId, 'venue');
  const venue = await Venue.findOne({ _id: venueId, organizationId, status: 'active' });
  if (!venue) throw new HttpError(400, 'INVALID_EVENT_VENUE', 'The venue must be active and belong to this organization.');
  return venue;
}
async function findFacility(organizationId: string, venueId: string, facilityId?: string | null) {
  if (!facilityId) return null;
  validateObjectId(facilityId, 'facility');
  const facility = await Facility.findOne({ _id: facilityId, organizationId, venueId, status: 'active' });
  if (!facility) throw new HttpError(400, 'INVALID_EVENT_FACILITY', 'The facility must be active and belong to the selected venue.');
  return facility;
}
function validateTimezone(timezone: string) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }); }
  catch { throw new HttpError(400, 'INVALID_TIMEZONE', 'A valid IANA time zone is required.'); }
}
async function assertNoScheduleConflict(input: {
  organizationId: string; venueId: string; facilityId?: string | null; startAt: Date; endAt: Date; excludeId?: string;
}) {
  const filter: Record<string, unknown> = {
    organizationId: input.organizationId,
    venueId: input.venueId,
    status: { $in: activeScheduleStatuses },
    startAt: { $lt: input.endAt },
    endAt: { $gt: input.startAt },
    ...(input.excludeId ? { _id: { $ne: input.excludeId } } : {}),
  };
  if (input.facilityId) filter.$or = [{ facilityId: input.facilityId }, { facilityId: null }];
  const conflict = await Event.findOne(filter).select('_id name code startAt endAt');
  if (conflict) throw new HttpError(409, 'EVENT_SCHEDULE_CONFLICT', 'Another planned or active event already reserves this venue or facility during the selected time.');
}

eventRouter.get('/:organizationId/events', loadOrganizationMembership, requireOrganizationPermission('operations:read'), asyncHandler(async (request, response) => {
  const parsed = listSchema.safeParse(request.query);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Event filters are invalid.');
  const { page, limit, search, status, venueId, from, to, sort, order } = parsed.data;
  const filter: Record<string, unknown> = { organizationId: request.organization!.id };
  if (status) filter.status = status;
  if (venueId) filter.venueId = venueId;
  if (from || to) {
    filter.startAt = { ...(to ? { $lt: new Date(to) } : {}) };
    filter.endAt = { ...(from ? { $gt: new Date(from) } : {}) };
  }
  if (search) filter.$or = [{ name: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }, { code: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }];
  const [events, total] = await Promise.all([
    Event.find(filter).sort({ [sort]: order === 'asc' ? 1 : -1, _id: 1 }).skip((page - 1) * limit).limit(limit)
      .populate('venueId', 'name code timezone').populate('facilityId', 'name code type capacity').lean(),
    Event.countDocuments(filter),
  ]);
  response.status(200).json({ success: true, data: { events, pagination: pageMeta(page, limit, total) } });
}));

eventRouter.post('/:organizationId/events', loadOrganizationMembership, requireOrganizationPermission('operations:write'), asyncHandler(async (request, response) => {
  const parsed = eventInputSchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Event details are invalid.');
  const organizationId = request.organization!.id;
  const venue = await findVenue(organizationId, parsed.data.venueId);
  const facility = await findFacility(organizationId, venue.id, parsed.data.facilityId);
  const timezone = parsed.data.timezone ?? venue.timezone ?? 'UTC';
  validateTimezone(timezone);
  if (facility?.capacity != null && parsed.data.expectedAttendance > facility.capacity) {
    throw new HttpError(400, 'ATTENDANCE_EXCEEDS_FACILITY_CAPACITY', 'Expected attendance cannot exceed the selected facility capacity.');
  }
  const event = await Event.create({
    ...parsed.data, organizationId, facilityId: facility?._id ?? null, timezone,
    startAt: new Date(parsed.data.startAt), endAt: new Date(parsed.data.endAt),
    status: 'draft', createdBy: request.auth!.userId, updatedBy: request.auth!.userId,
    statusHistory: [{ from: null, to: 'draft', actorUserId: request.auth!.userId, reason: 'Event created', at: new Date() }],
  }).catch(error => { if (duplicateKey(error)) throw new HttpError(409, 'DUPLICATE_EVENT_CODE', 'An event with this code already exists in this organization.'); throw error; });
  await recordAuditEvent({ organizationId, actorUserId: request.auth!.userId, action: 'event.created', targetType: 'event', targetId: String(event._id), metadata: { code: event.code, venueId: String(event.venueId), status: event.status } });
  response.status(201).json({ success: true, data: { event } });
}));

eventRouter.get('/:organizationId/events/:eventId', loadOrganizationMembership, requireOrganizationPermission('operations:read'), asyncHandler(async (request, response) => {
  validateObjectId(routeParam(routeParam(request.params.eventId)), 'event');
  const event = await Event.findOne({ _id: routeParam(request.params.eventId), organizationId: request.organization!.id })
    .populate('venueId', 'name code timezone').populate('facilityId', 'name code type capacity').lean();
  if (!event) throw new HttpError(404, 'EVENT_NOT_FOUND', 'The event was not found.');
  response.status(200).json({ success: true, data: { event } });
}));

eventRouter.patch('/:organizationId/events/:eventId', loadOrganizationMembership, requireOrganizationPermission('operations:write'), asyncHandler(async (request, response) => {
  validateObjectId(routeParam(routeParam(request.params.eventId)), 'event');
  const parsed = updateEventSchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Event update is invalid.');
  const organizationId = request.organization!.id;
  const event = await Event.findOne({ _id: routeParam(request.params.eventId), organizationId });
  if (!event) throw new HttpError(404, 'EVENT_NOT_FOUND', 'The event was not found.');
  if (!['draft', 'planned'].includes(event.status)) throw new HttpError(409, 'EVENT_LOCKED', 'Event details cannot be changed after confirmation. Use an approved rescheduling workflow in a future milestone.');
  const venueId = parsed.data.venueId ?? String(event.venueId);
  const venue = await findVenue(organizationId, venueId);
  const facilityId = parsed.data.venueId && parsed.data.venueId !== String(event.venueId) && parsed.data.facilityId === undefined ? null : parsed.data.facilityId !== undefined ? parsed.data.facilityId : String(event.facilityId ?? '');
  const facility = await findFacility(organizationId, venueId, facilityId || null);
  const startAt = parsed.data.startAt ? new Date(parsed.data.startAt) : event.startAt;
  const endAt = parsed.data.endAt ? new Date(parsed.data.endAt) : event.endAt;
  if (startAt >= endAt) throw new HttpError(400, 'INVALID_EVENT_WINDOW', 'Event end must be later than event start.');
  const expectedAttendance = parsed.data.expectedAttendance ?? event.expectedAttendance;
  if (facility?.capacity != null && expectedAttendance > facility.capacity) throw new HttpError(400, 'ATTENDANCE_EXCEEDS_FACILITY_CAPACITY', 'Expected attendance cannot exceed the selected facility capacity.');
  const timezone = parsed.data.timezone ?? event.timezone ?? venue.timezone ?? 'UTC';
  validateTimezone(timezone);
  if (event.status === 'planned') await assertNoScheduleConflict({ organizationId, venueId, facilityId: facility?._id ? String(facility._id) : null, startAt, endAt, excludeId: String(event._id) });
  Object.assign(event, parsed.data, { venueId, facilityId: facility?._id ?? null, startAt, endAt, timezone, updatedBy: request.auth!.userId });
  await event.save();
  await recordAuditEvent({ organizationId, actorUserId: request.auth!.userId, action: 'event.updated', targetType: 'event', targetId: String(event._id), metadata: { changedFields: Object.keys(parsed.data).join(',') } });
  response.status(200).json({ success: true, data: { event } });
}));

eventRouter.patch('/:organizationId/events/:eventId/status', loadOrganizationMembership, requireOrganizationPermission('operations:write'), asyncHandler(async (request, response) => {
  validateObjectId(routeParam(routeParam(request.params.eventId)), 'event');
  const parsed = statusSchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'A valid target event status is required.');
  const organizationId = request.organization!.id;
  const event = await Event.findOne({ _id: routeParam(request.params.eventId), organizationId });
  if (!event) throw new HttpError(404, 'EVENT_NOT_FOUND', 'The event was not found.');
  if (!allowedTransitions[event.status]?.includes(parsed.data.status)) throw new HttpError(409, 'INVALID_EVENT_TRANSITION', `An event cannot move from ${event.status} to ${parsed.data.status}.`);
  if (activeScheduleStatuses.includes(parsed.data.status)) {
    await assertNoScheduleConflict({ organizationId, venueId: String(event.venueId), facilityId: event.facilityId ? String(event.facilityId) : null, startAt: event.startAt, endAt: event.endAt, excludeId: String(event._id) });
  }
  const updated = await Event.findOneAndUpdate(
    { _id: event._id, organizationId, status: event.status },
    { $set: { status: parsed.data.status, updatedBy: request.auth!.userId }, $push: { statusHistory: { from: event.status, to: parsed.data.status, actorUserId: request.auth!.userId, reason: parsed.data.reason ?? '', at: new Date() } } },
    { new: true, runValidators: true },
  );
  if (!updated) throw new HttpError(409, 'EVENT_STATE_CHANGED', 'The event was updated by another operator. Refresh and try again.');
  await recordAuditEvent({ organizationId, actorUserId: request.auth!.userId, action: 'event.status_changed', targetType: 'event', targetId: String(event._id), metadata: { from: event.status, to: parsed.data.status, reason: parsed.data.reason ?? '' } });
  response.status(200).json({ success: true, data: { event: updated } });
}));
