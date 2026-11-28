import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate } from '../middleware/authenticate.js';
import { loadOrganizationMembership, requireOrganizationPermission } from '../middleware/organization-access.js';
import { FACILITY_TYPES, Facility, type FacilityType } from '../models/facility.model.js';
import { Venue } from '../models/venue.model.js';
import { recordAuditEvent } from '../services/audit.service.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';

export const venueRouter = Router();
venueRouter.use(authenticate);

const codeSchema = z.string().trim().min(2).max(32).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const addressSchema = z.object({
  line1: z.string().trim().max(160).optional(),
  line2: z.string().trim().max(160).optional(),
  city: z.string().trim().max(100).optional(),
  region: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(24).optional(),
  countryCode: z.string().trim().length(2).optional(),
});
const createVenueSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: codeSchema,
  description: z.string().trim().max(1000).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  address: addressSchema.optional(),
});
const updateVenueSchema = createVenueSchema.partial().refine((value) => Object.keys(value).length > 0, {
  message: 'At least one field must be supplied.',
});
const facilitySchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: codeSchema,
  type: z.enum(FACILITY_TYPES),
  description: z.string().trim().max(1000).optional(),
  parentFacilityId: z.string().regex(/^[a-f0-9]{24}$/i).nullable().optional(),
  floorLabel: z.string().trim().max(40).optional(),
  capacity: z.number().int().min(1).max(1_000_000).nullable().optional(),
  areaSqM: z.number().min(0.1).max(10_000_000).nullable().optional(),
});
const updateFacilitySchema = facilitySchema.partial().refine((value) => Object.keys(value).length > 0, {
  message: 'At least one field must be supplied.',
});
const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  sort: z.enum(['name', 'createdAt', 'updatedAt']).default('name'),
  order: z.enum(['asc', 'desc']).default('asc'),
});
const facilityListSchema = listSchema.extend({ type: z.enum(FACILITY_TYPES).optional() });

function duplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function validateObjectId(value: string, label: string): void {
  if (!mongoose.isValidObjectId(value)) {
    throw new HttpError(400, `INVALID_${label.toUpperCase()}_ID`, `The ${label} identifier is invalid.`);
  }
}

async function findVenue(organizationId: string, venueId: string) {
  validateObjectId(venueId, 'venue');
  const venue = await Venue.findOne({ _id: venueId, organizationId });
  if (!venue) throw new HttpError(404, 'VENUE_NOT_FOUND', 'The venue was not found.');
  return venue;
}

async function validateParent(input: {
  organizationId: string;
  venueId: string;
  parentFacilityId?: string | null;
  type: FacilityType;
  capacity?: number | null;
  currentFacilityId?: string;
}) {
  if (!input.parentFacilityId) return null;
  validateObjectId(input.parentFacilityId, 'parent facility');
  if (input.currentFacilityId && input.parentFacilityId === input.currentFacilityId) {
    throw new HttpError(400, 'INVALID_FACILITY_HIERARCHY', 'A facility cannot be its own parent.');
  }

  const parent = await Facility.findOne({
    _id: input.parentFacilityId,
    organizationId: input.organizationId,
    venueId: input.venueId,
    status: 'active',
  });
  if (!parent) throw new HttpError(400, 'INVALID_PARENT_FACILITY', 'The parent facility must be active and belong to this venue.');
  if (input.currentFacilityId) {
    let ancestor = parent;
    const visited = new Set<string>();
    while (ancestor) {
      const ancestorId = String(ancestor._id);
      if (ancestorId === input.currentFacilityId) {
        throw new HttpError(400, 'INVALID_FACILITY_HIERARCHY', 'A facility cannot be moved beneath one of its descendants.');
      }
      if (visited.has(ancestorId)) {
        throw new HttpError(409, 'FACILITY_HIERARCHY_CORRUPT', 'The existing facility hierarchy contains a cycle.');
      }
      visited.add(ancestorId);
      if (!ancestor.parentFacilityId) break;
      const nextAncestor = await Facility.findOne({
        _id: ancestor.parentFacilityId,
        organizationId: input.organizationId,
        venueId: input.venueId,
      });
      if (!nextAncestor) {
        throw new HttpError(409, 'FACILITY_HIERARCHY_CORRUPT', 'The existing facility hierarchy contains a missing parent.');
      }
      ancestor = nextAncestor;
    }
  }
  const allowedChildren: Record<string, FacilityType[]> = {
    building: ['hall', 'room'],
    hall: ['room', 'zone', 'stage'],
    room: ['zone'],
  };
  if (!allowedChildren[parent.type]?.includes(input.type)) {
    throw new HttpError(400, 'INVALID_FACILITY_HIERARCHY', 'The selected parent cannot contain this facility type.');
  }
  if (parent.capacity !== null && parent.capacity !== undefined && input.capacity != null && input.capacity > parent.capacity) {
    throw new HttpError(400, 'CAPACITY_EXCEEDS_PARENT', 'A child facility cannot exceed its parent capacity.');
  }
  return parent;
}

function pageMeta(page: number, limit: number, total: number) {
  return { page, limit, total, pages: Math.ceil(total / limit) };
}

venueRouter.get('/:organizationId/venues', loadOrganizationMembership, requireOrganizationPermission('operations:read'), asyncHandler(async (request, response) => {
  const parsed = listSchema.safeParse(request.query);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Venue filters are invalid.');
  const { page, limit, search, status, sort, order } = parsed.data;
  const filter: Record<string, unknown> = { organizationId: request.organization!.id };
  if (status) filter.status = status;
  if (search) filter.$or = [{ name: { $regex: escapeRegex(search), $options: 'i' } }, { code: { $regex: escapeRegex(search), $options: 'i' } }];
  const [venues, total] = await Promise.all([
    Venue.find(filter).sort({ [sort]: order === 'asc' ? 1 : -1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Venue.countDocuments(filter),
  ]);
  response.status(200).json({ success: true, data: { venues, pagination: pageMeta(page, limit, total) } });
}));

venueRouter.post('/:organizationId/venues', loadOrganizationMembership, requireOrganizationPermission('operations:write'), asyncHandler(async (request, response) => {
  const parsed = createVenueSchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Venue details are invalid.');
  try {
    const venue = await Venue.create({
      ...parsed.data,
      organizationId: request.organization!.id,
      createdBy: request.auth!.userId,
      updatedBy: request.auth!.userId,
    });
    await recordAuditEvent({
      organizationId: request.organization!.id,
      actorUserId: request.auth!.userId,
      action: 'venue.created',
      targetType: 'venue',
      targetId: String(venue._id),
      metadata: { code: venue.code, name: venue.name },
    });
    response.status(201).json({ success: true, data: { venue } });
  } catch (error) {
    if (duplicateKey(error)) throw new HttpError(409, 'VENUE_CODE_TAKEN', 'A venue with that code already exists in this organization.');
    throw error;
  }
}));

venueRouter.get('/:organizationId/venues/:venueId', loadOrganizationMembership, requireOrganizationPermission('operations:read'), asyncHandler(async (request, response) => {
  const venue = await findVenue(request.organization!.id, String(request.params.venueId));
  response.status(200).json({ success: true, data: { venue } });
}));

venueRouter.patch('/:organizationId/venues/:venueId', loadOrganizationMembership, requireOrganizationPermission('operations:write'), asyncHandler(async (request, response) => {
  const parsed = updateVenueSchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Venue updates are invalid.');
  const venue = await findVenue(request.organization!.id, String(request.params.venueId));
  Object.assign(venue, parsed.data, { updatedBy: request.auth!.userId });
  try {
    await venue.save();
  } catch (error) {
    if (duplicateKey(error)) throw new HttpError(409, 'VENUE_CODE_TAKEN', 'A venue with that code already exists in this organization.');
    throw error;
  }
  await recordAuditEvent({
    organizationId: request.organization!.id,
    actorUserId: request.auth!.userId,
    action: 'venue.updated',
    targetType: 'venue',
    targetId: String(venue._id),
    metadata: { fields: Object.keys(parsed.data).join(',') },
  });
  response.status(200).json({ success: true, data: { venue } });
}));

venueRouter.delete('/:organizationId/venues/:venueId', loadOrganizationMembership, requireOrganizationPermission('operations:write'), asyncHandler(async (request, response) => {
  const venue = await findVenue(request.organization!.id, String(request.params.venueId));
  const activeFacilities = await Facility.countDocuments({ organizationId: request.organization!.id, venueId: venue._id, status: 'active' });
  if (activeFacilities > 0) throw new HttpError(409, 'VENUE_HAS_ACTIVE_FACILITIES', 'Deactivate all active facilities before deactivating this venue.');
  if (venue.status !== 'inactive') {
    venue.status = 'inactive';
    venue.updatedBy = new mongoose.Types.ObjectId(request.auth!.userId);
    await venue.save();
    await recordAuditEvent({
      organizationId: request.organization!.id,
      actorUserId: request.auth!.userId,
      action: 'venue.deactivated',
      targetType: 'venue',
      targetId: String(venue._id),
      metadata: { code: venue.code },
    });
  }
  response.status(200).json({ success: true, data: { venue } });
}));

venueRouter.get('/:organizationId/venues/:venueId/facilities', loadOrganizationMembership, requireOrganizationPermission('operations:read'), asyncHandler(async (request, response) => {
  const venue = await findVenue(request.organization!.id, String(request.params.venueId));
  const parsed = facilityListSchema.safeParse(request.query);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Facility filters are invalid.');
  const { page, limit, search, status, sort, order, type } = parsed.data;
  const filter: Record<string, unknown> = { organizationId: request.organization!.id, venueId: venue._id };
  if (status) filter.status = status;
  if (type) filter.type = type;
  if (search) filter.$or = [{ name: { $regex: escapeRegex(search), $options: 'i' } }, { code: { $regex: escapeRegex(search), $options: 'i' } }];
  const [facilities, total] = await Promise.all([
    Facility.find(filter).sort({ [sort]: order === 'asc' ? 1 : -1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Facility.countDocuments(filter),
  ]);
  response.status(200).json({ success: true, data: { facilities, pagination: pageMeta(page, limit, total) } });
}));

venueRouter.post('/:organizationId/venues/:venueId/facilities', loadOrganizationMembership, requireOrganizationPermission('operations:write'), asyncHandler(async (request, response) => {
  const parsed = facilitySchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Facility details are invalid.');
  const venue = await findVenue(request.organization!.id, String(request.params.venueId));
  if (venue.status !== 'active') throw new HttpError(409, 'VENUE_INACTIVE', 'Facilities cannot be added to an inactive venue.');
  await validateParent({
    organizationId: request.organization!.id,
    venueId: String(venue._id),
    parentFacilityId: parsed.data.parentFacilityId,
    type: parsed.data.type,
    capacity: parsed.data.capacity,
  });
  try {
    const facility = await Facility.create({
      ...parsed.data,
      organizationId: request.organization!.id,
      venueId: venue._id,
      createdBy: request.auth!.userId,
      updatedBy: request.auth!.userId,
    });
    await recordAuditEvent({
      organizationId: request.organization!.id,
      actorUserId: request.auth!.userId,
      action: 'facility.created',
      targetType: 'facility',
      targetId: String(facility._id),
      metadata: { venueId: String(venue._id), code: facility.code, type: facility.type },
    });
    response.status(201).json({ success: true, data: { facility } });
  } catch (error) {
    if (duplicateKey(error)) throw new HttpError(409, 'FACILITY_CODE_TAKEN', 'A facility with that code already exists in this venue.');
    throw error;
  }
}));

venueRouter.get('/:organizationId/venues/:venueId/facilities/:facilityId', loadOrganizationMembership, requireOrganizationPermission('operations:read'), asyncHandler(async (request, response) => {
  const venue = await findVenue(request.organization!.id, String(request.params.venueId));
  validateObjectId(String(request.params.facilityId), 'facility');
  const facility = await Facility.findOne({ _id: String(request.params.facilityId), organizationId: request.organization!.id, venueId: venue._id });
  if (!facility) throw new HttpError(404, 'FACILITY_NOT_FOUND', 'The facility was not found.');
  response.status(200).json({ success: true, data: { facility } });
}));

venueRouter.patch('/:organizationId/venues/:venueId/facilities/:facilityId', loadOrganizationMembership, requireOrganizationPermission('operations:write'), asyncHandler(async (request, response) => {
  const parsed = updateFacilitySchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Facility updates are invalid.');
  const venue = await findVenue(request.organization!.id, String(request.params.venueId));
  validateObjectId(String(request.params.facilityId), 'facility');
  const facility = await Facility.findOne({ _id: String(request.params.facilityId), organizationId: request.organization!.id, venueId: venue._id });
  if (!facility) throw new HttpError(404, 'FACILITY_NOT_FOUND', 'The facility was not found.');
  const nextType = parsed.data.type ?? facility.type;
  const nextParentId = parsed.data.parentFacilityId === undefined ? String(facility.parentFacilityId ?? '') || null : parsed.data.parentFacilityId;
  const nextCapacity = parsed.data.capacity === undefined ? facility.capacity : parsed.data.capacity;
  await validateParent({
    organizationId: request.organization!.id,
    venueId: String(venue._id),
    parentFacilityId: nextParentId,
    type: nextType,
    capacity: nextCapacity,
    currentFacilityId: String(facility._id),
  });
  const activeChildren = await Facility.find({ organizationId: request.organization!.id, parentFacilityId: facility._id, status: 'active' }).select('capacity');
  if (activeChildren.length && !['building', 'hall', 'room'].includes(nextType)) {
    throw new HttpError(409, 'FACILITY_HAS_CHILDREN', 'A facility with active children must remain a container type.');
  }
  if (nextCapacity != null && activeChildren.some((child) => child.capacity != null && child.capacity > nextCapacity)) {
    throw new HttpError(409, 'CAPACITY_BELOW_CHILDREN', 'The capacity cannot be lower than an active child facility capacity.');
  }
  const previousValues = { name: facility.name, code: facility.code, type: facility.type, capacity: facility.capacity };
  Object.assign(facility, parsed.data, { updatedBy: request.auth!.userId });
  try {
    await facility.save();
  } catch (error) {
    if (duplicateKey(error)) throw new HttpError(409, 'FACILITY_CODE_TAKEN', 'A facility with that code already exists in this venue.');
    throw error;
  }
  await recordAuditEvent({
    organizationId: request.organization!.id,
    actorUserId: request.auth!.userId,
    action: 'facility.updated',
    targetType: 'facility',
    targetId: String(facility._id),
    metadata: { previousName: previousValues.name, newName: facility.name, previousCode: previousValues.code, newCode: facility.code },
  });
  response.status(200).json({ success: true, data: { facility } });
}));

venueRouter.delete('/:organizationId/venues/:venueId/facilities/:facilityId', loadOrganizationMembership, requireOrganizationPermission('operations:write'), asyncHandler(async (request, response) => {
  const venue = await findVenue(request.organization!.id, String(request.params.venueId));
  validateObjectId(String(request.params.facilityId), 'facility');
  const facility = await Facility.findOne({ _id: String(request.params.facilityId), organizationId: request.organization!.id, venueId: venue._id });
  if (!facility) throw new HttpError(404, 'FACILITY_NOT_FOUND', 'The facility was not found.');
  const activeChildren = await Facility.countDocuments({ organizationId: request.organization!.id, venueId: venue._id, parentFacilityId: facility._id, status: 'active' });
  if (activeChildren > 0) throw new HttpError(409, 'FACILITY_HAS_ACTIVE_CHILDREN', 'Deactivate child facilities before deactivating this facility.');
  if (facility.status !== 'inactive') {
    facility.status = 'inactive';
    facility.updatedBy = new mongoose.Types.ObjectId(request.auth!.userId);
    await facility.save();
    await recordAuditEvent({
      organizationId: request.organization!.id,
      actorUserId: request.auth!.userId,
      action: 'facility.deactivated',
      targetType: 'facility',
      targetId: String(facility._id),
      metadata: { venueId: String(venue._id), code: facility.code },
    });
  }
  response.status(200).json({ success: true, data: { facility } });
}));
