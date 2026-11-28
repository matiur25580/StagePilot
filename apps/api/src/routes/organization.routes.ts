import { Router } from 'express';
import { z } from 'zod';
import { authenticate, type AuthRequest } from '../auth/auth.middleware.js';
import { requireOrganization, type TenantRequest } from '../middleware/require-organization.js';
import { Organization } from '../models/Organization.js';
import { Membership } from '../models/Membership.js';
import { AuditEvent } from '../models/AuditEvent.js';

export const organizationRouter = Router();
organizationRouter.use(authenticate);

organizationRouter.get('/', async (request, response, next) => {
  try {
    const auth = (request as AuthRequest).auth!;
    const memberships = await Membership.find({ userId: auth.userId, status: 'active' }).populate('organizationId', 'name slug status').lean();
    const data = memberships.filter(m => m.organizationId && typeof m.organizationId === 'object' && m.organizationId.status === 'active').map(m => ({
      id: String((m.organizationId as any)._id), name: (m.organizationId as any).name, slug: (m.organizationId as any).slug, role: m.role,
    }));
    response.json({ success: true, data });
  } catch (error) { next(error); }
});

organizationRouter.get('/current', requireOrganization(), async (request, response, next) => {
  try {
    const tenant = (request as TenantRequest).tenant!;
    const organization = await Organization.findById(tenant.organizationId).select('_id name slug status createdAt').lean();
    response.json({ success: true, data: { ...organization, role: tenant.role } });
  } catch (error) { next(error); }
});

const updateSchema = z.object({ name: z.string().trim().min(2).max(160) }).strict();
organizationRouter.patch('/current', requireOrganization('owner', 'admin'), async (request, response, next) => {
  try {
    const parsed = updateSchema.safeParse(request.body);
    if (!parsed.success) { response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Organization name must be 2–160 characters.' } }); return; }
    const tenant = (request as TenantRequest).tenant!;
    const organization = await Organization.findByIdAndUpdate(tenant.organizationId, { $set: { name: parsed.data.name } }, { new: true, runValidators: true }).select('_id name slug status');
    await AuditEvent.create({ organizationId: tenant.organizationId, actorUserId: (request as TenantRequest).auth!.userId, action: 'organization.updated', resourceType: 'organization', resourceId: tenant.organizationId, metadata: { changedFields: ['name'] }, ipAddress: request.ip });
    response.json({ success: true, data: organization });
  } catch (error) { next(error); }
});
