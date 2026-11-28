import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate } from '../middleware/authenticate.js';
import { loadOrganizationMembership, requireOrganizationPermission } from '../middleware/organization-access.js';
import { Membership, type OrganizationRole } from '../models/membership.model.js';
import { Organization } from '../models/organization.model.js';
import { recordAuditEvent } from '../services/audit.service.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';

export const organizationRouter = Router();
organizationRouter.use(authenticate);

const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80).optional(),
});
const roleSchema = z.object({ role: z.enum(['admin', 'operations_manager', 'member', 'viewer']) });
const statusSchema = z.object({ status: z.enum(['active', 'suspended']) });

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}

organizationRouter.post('/', asyncHandler(async (request, response) => {
  const parsed = createOrganizationSchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Organization details are invalid.');
  const userId = request.auth!.userId;
  const slug = parsed.data.slug ?? slugify(parsed.data.name);
  if (!slug) throw new HttpError(400, 'INVALID_SLUG', 'A valid organization name is required.');

  let organization;
  try {
    organization = await Organization.create({ name: parsed.data.name, slug, createdBy: userId });
    await Membership.create({ organizationId: organization._id, userId, role: 'owner', status: 'active' });
    await recordAuditEvent({
      organizationId: String(organization._id),
      actorUserId: userId,
      action: 'organization.created',
      targetType: 'organization',
      targetId: String(organization._id),
      metadata: { slug: organization.slug },
    });
  } catch (error) {
    if (organization) {
      await Membership.deleteMany({ organizationId: organization._id, userId });
      await Organization.deleteOne({ _id: organization._id });
    }
    if (isDuplicateKeyError(error)) throw new HttpError(409, 'ORGANIZATION_SLUG_TAKEN', 'That organization slug is already in use.');
    throw error;
  }
  response.status(201).json({
    success: true,
    data: { organization: { id: String(organization._id), name: organization.name, slug: organization.slug, role: 'owner' } },
  });
}));

organizationRouter.get('/', asyncHandler(async (request, response) => {
  const memberships = await Membership.find({ userId: request.auth!.userId, status: 'active' }).populate({
    path: 'organizationId',
    match: { status: 'active' },
    select: 'name slug status',
  });
  const organizations = memberships
    .filter((membership) => membership.organizationId)
    .map((membership) => {
      const organization = membership.organizationId as unknown as { _id: mongoose.Types.ObjectId; name: string; slug: string };
      return { id: String(organization._id), name: organization.name, slug: organization.slug, role: membership.role };
    });
  response.status(200).json({ success: true, data: { organizations } });
}));

organizationRouter.get('/:organizationId', loadOrganizationMembership, requireOrganizationPermission('organization:read'), asyncHandler(async (request, response) => {
  const organization = await Organization.findById(request.organization!.id).select('name slug status createdAt');
  if (!organization) throw new HttpError(404, 'ORGANIZATION_NOT_FOUND', 'The organization was not found.');
  response.status(200).json({
    success: true,
    data: { organization: { id: String(organization._id), name: organization.name, slug: organization.slug, status: organization.status, role: request.organization!.role } },
  });
}));

organizationRouter.get('/:organizationId/members', loadOrganizationMembership, requireOrganizationPermission('members:read'), asyncHandler(async (request, response) => {
  const memberships = await Membership.find({ organizationId: request.organization!.id }).populate('userId', 'email displayName');
  const members = memberships.map((membership) => {
    const user = membership.userId as unknown as { _id: mongoose.Types.ObjectId; email: string; displayName: string };
    return { id: String(membership._id), user: { id: String(user._id), email: user.email, displayName: user.displayName }, role: membership.role, status: membership.status };
  });
  response.status(200).json({ success: true, data: { members } });
}));

organizationRouter.patch('/:organizationId/members/:membershipId/role', loadOrganizationMembership, requireOrganizationPermission('members:manage'), asyncHandler(async (request, response) => {
  const parsed = roleSchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'The requested role is invalid.');
  if (request.organization!.role !== 'owner') throw new HttpError(403, 'FORBIDDEN', 'Only the organization owner can change member roles.');
  if (!mongoose.isValidObjectId(request.params.membershipId)) throw new HttpError(400, 'INVALID_MEMBERSHIP_ID', 'The membership identifier is invalid.');

  const target = await Membership.findOne({ _id: request.params.membershipId, organizationId: request.organization!.id });
  if (!target) throw new HttpError(404, 'MEMBERSHIP_NOT_FOUND', 'The membership was not found.');
  if (target.role === 'owner') throw new HttpError(409, 'OWNER_ROLE_PROTECTED', 'Ownership transfer is not part of this endpoint.');
  const previousRole = target.role;
  target.role = parsed.data.role as OrganizationRole;
  await target.save();
  await recordAuditEvent({
    organizationId: request.organization!.id,
    actorUserId: request.auth!.userId,
    action: 'membership.role_changed',
    targetType: 'membership',
    targetId: String(target._id),
    metadata: { previousRole, newRole: target.role },
  });
  response.status(200).json({ success: true, data: { membership: { id: String(target._id), role: target.role, status: target.status } } });
}));

organizationRouter.patch('/:organizationId/members/:membershipId/status', loadOrganizationMembership, requireOrganizationPermission('members:manage'), asyncHandler(async (request, response) => {
  const parsed = statusSchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'The requested membership status is invalid.');
  if (!mongoose.isValidObjectId(request.params.membershipId)) throw new HttpError(400, 'INVALID_MEMBERSHIP_ID', 'The membership identifier is invalid.');

  const target = await Membership.findOne({ _id: request.params.membershipId, organizationId: request.organization!.id });
  if (!target) throw new HttpError(404, 'MEMBERSHIP_NOT_FOUND', 'The membership was not found.');
  if (target.role === 'owner') throw new HttpError(409, 'OWNER_STATUS_PROTECTED', 'The organization owner cannot be suspended.');
  if (String(target.userId) === request.auth!.userId) throw new HttpError(409, 'SELF_STATUS_CHANGE', 'You cannot change your own membership status.');
  const previousStatus = target.status;
  target.status = parsed.data.status;
  await target.save();
  await recordAuditEvent({
    organizationId: request.organization!.id,
    actorUserId: request.auth!.userId,
    action: 'membership.status_changed',
    targetType: 'membership',
    targetId: String(target._id),
    metadata: { previousStatus, newStatus: target.status },
  });
  response.status(200).json({ success: true, data: { membership: { id: String(target._id), role: target.role, status: target.status } } });
}));
