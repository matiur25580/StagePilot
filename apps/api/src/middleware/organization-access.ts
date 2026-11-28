import mongoose from 'mongoose';
import type { RequestHandler } from 'express';
import { Membership } from '../models/membership.model.js';
import { Organization } from '../models/organization.model.js';
import type { Permission } from '../auth/permissions.js';
import { hasPermission } from '../auth/permissions.js';
import { HttpError } from '../utils/http-error.js';

export const loadOrganizationMembership: RequestHandler = async (request, _response, next) => {
  try {
    const userId = request.auth?.userId;
    const organizationId = request.params.organizationId;
    if (!userId) throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.');
    if (!mongoose.isValidObjectId(organizationId)) {
      throw new HttpError(400, 'INVALID_ORGANIZATION_ID', 'The organization identifier is invalid.');
    }

    const organization = await Organization.findOne({ _id: organizationId, status: 'active' }).select('_id');
    if (!organization) throw new HttpError(404, 'ORGANIZATION_NOT_FOUND', 'The organization was not found.');

    const membership = await Membership.findOne({
      organizationId: organization._id,
      userId,
      status: 'active',
    });
    if (!membership) throw new HttpError(404, 'ORGANIZATION_NOT_FOUND', 'The organization was not found.');

    request.organization = {
      id: String(organization._id),
      role: membership.role,
      membershipId: String(membership._id),
    };
    next();
  } catch (error) {
    next(error);
  }
};

export function requireOrganizationPermission(permission: Permission): RequestHandler {
  return (request, _response, next) => {
    if (!request.organization || !hasPermission(request.organization.role, permission)) {
      next(new HttpError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'));
      return;
    }
    next();
  };
}
