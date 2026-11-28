import type { NextFunction, Request, Response } from 'express';
import type { AuthRequest } from '../auth/auth.middleware.js';
import { Membership } from '../models/Membership.js';
import { Organization } from '../models/Organization.js';

export interface TenantRequest extends AuthRequest {
  tenant?: { organizationId: string; role: string };
}

export function requireOrganization(...roles: string[]) {
  return async (request: Request, response: Response, next: NextFunction) => {
    const req = request as TenantRequest;
    if (!req.auth) {
      response.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } });
      return;
    }
    const organizationId = request.header('x-organization-id');
    if (!organizationId || !/^[a-f\d]{24}$/i.test(organizationId)) {
      response.status(400).json({ success: false, error: { code: 'ORGANIZATION_REQUIRED', message: 'A valid X-Organization-Id header is required.' } });
      return;
    }
    try {
      const membership = await Membership.findOne({ userId: req.auth.userId, organizationId, status: 'active' }).lean();
      if (!membership) {
        response.status(403).json({ success: false, error: { code: 'TENANT_ACCESS_DENIED', message: 'Active organization membership is required.' } });
        return;
      }
      const organization = await Organization.findOne({ _id: organizationId, status: 'active' }).select('_id').lean();
      if (!organization) {
        response.status(404).json({ success: false, error: { code: 'ORGANIZATION_NOT_FOUND', message: 'Organization is not available.' } });
        return;
      }
      if (roles.length && !roles.includes(membership.role)) {
        response.status(403).json({ success: false, error: { code: 'INSUFFICIENT_ROLE', message: 'Your organization role cannot perform this action.' } });
        return;
      }
      req.tenant = { organizationId: String(organization._id), role: membership.role };
      next();
    } catch (error) { next(error); }
  };
}
