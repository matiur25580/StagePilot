import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { registerSchema, loginSchema } from './auth.schemas.js';
import { User } from '../models/User.js';
import { Organization } from '../models/Organization.js';
import { Membership } from '../models/Membership.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { AuditEvent } from '../models/AuditEvent.js';
import { authenticate, type AuthRequest } from './auth.middleware.js';

export const authRouter = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false });
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const slugify = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);

function accessToken(user: { id: string; email: string }) {
  return jwt.sign({ email: user.email, typ: 'access' }, env.JWT_ACCESS_SECRET, {
    subject: user.id, expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'], issuer: 'stagepilot', audience: 'stagepilot-api',
  });
}
function setCookie(response: import('express').Response, token: string) {
  response.cookie('sp_refresh', token, { httpOnly: true, secure: env.COOKIE_SECURE === 'true', sameSite: 'strict', path: '/api/v1/auth', maxAge: env.REFRESH_TOKEN_DAYS * 86400000 });
}
async function newRefresh(userId: string, familyId: string, request: import('express').Request) {
  const token = randomBytes(48).toString('base64url');
  await RefreshSession.create({ userId, familyId, tokenHash: hash(token), expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 86400000), userAgent: request.get('user-agent')?.slice(0, 500), ipAddress: request.ip });
  return token;
}
async function audit(action: string, userId: string, request: import('express').Request, organizationId?: string) {
  await AuditEvent.create({ action, resourceType: 'identity', actorUserId: userId, organizationId: organizationId ?? null, ipAddress: request.ip });
}
function organizations(memberships: any[]) {
  return memberships.filter(m => m.organizationId && typeof m.organizationId === 'object' && m.organizationId.status === 'active').map(m => ({
    id: String(m.organizationId._id), name: m.organizationId.name, slug: m.organizationId.slug, role: m.role,
  }));
}

authRouter.post('/register', registerLimiter, async (request, response, next) => {
  let userId: string | undefined;
  try {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) { response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Registration details are invalid.', details: parsed.error.flatten() } }); return; }
    const email = parsed.data.email.toLowerCase();
    if (await User.exists({ email })) { response.status(409).json({ success: false, error: { code: 'EMAIL_IN_USE', message: 'An account with this email already exists.' } }); return; }
    const user = await User.create({ email, fullName: parsed.data.fullName, passwordHash: await bcrypt.hash(parsed.data.password, 12) });
    userId = String(user._id);
    const base = slugify(parsed.data.organizationName) || 'organization';
    let slug = base, suffix = 1;
    while (await Organization.exists({ slug })) slug = base + '-' + suffix++;
    const organization = await Organization.create({ name: parsed.data.organizationName, slug, createdBy: user._id });
    await Membership.create({ userId: user._id, organizationId: organization._id, role: 'owner', status: 'active' });
    const refresh = await newRefresh(userId, randomUUID(), request);
    setCookie(response, refresh);
    await audit('auth.register', userId, request, String(organization._id));
    response.status(201).json({ success: true, data: { accessToken: accessToken({ id: userId, email }), user: { id: userId, email, fullName: user.fullName }, organizations: [{ id: String(organization._id), name: organization.name, slug: organization.slug, role: 'owner' }] } });
  } catch (error) {
    if (userId) await Promise.all([RefreshSession.deleteMany({ userId }), Membership.deleteMany({ userId }), Organization.deleteMany({ createdBy: userId }), User.deleteOne({ _id: userId })]).catch(() => undefined);
    next(error);
  }
});

authRouter.post('/login', loginLimiter, async (request, response, next) => {
  try {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) { response.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Email and password are required.' } }); return; }
    const user = await User.findOne({ email: parsed.data.email.toLowerCase() }).select('+passwordHash');
    if (!user || user.status !== 'active' || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      response.status(401).json({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } }); return;
    }
    user.lastLoginAt = new Date(); await user.save();
    const memberships = await Membership.find({ userId: user._id, status: 'active' }).populate('organizationId', 'name slug status').lean();
    const orgs = organizations(memberships);
    const refresh = await newRefresh(String(user._id), randomUUID(), request);
    setCookie(response, refresh);
    await audit('auth.login', String(user._id), request);
    response.json({ success: true, data: { accessToken: accessToken({ id: String(user._id), email: user.email }), user: { id: String(user._id), email: user.email, fullName: user.fullName }, organizations: orgs } });
  } catch (error) { next(error); }
});

authRouter.post('/refresh', loginLimiter, async (request, response, next) => {
  try {
    const token = request.cookies?.sp_refresh as string | undefined;
    if (!token) { response.status(401).json({ success: false, error: { code: 'REFRESH_REQUIRED', message: 'Refresh session is required.' } }); return; }
    const tokenHash = hash(token), now = new Date();
    const session = await RefreshSession.findOneAndUpdate({ tokenHash, revokedAt: null, expiresAt: { $gt: now } }, { $set: { revokedAt: now } }, { new: false });
    if (!session) {
      const prior = await RefreshSession.findOne({ tokenHash }).select('+tokenHash +replacedByHash');
      if (prior?.revokedAt) await RefreshSession.updateMany({ familyId: prior.familyId, revokedAt: null }, { $set: { revokedAt: now } });
      response.clearCookie('sp_refresh', { path: '/api/v1/auth' });
      response.status(401).json({ success: false, error: { code: 'REFRESH_INVALID', message: 'Refresh session is invalid or expired.' } }); return;
    }
    const user = await User.findOne({ _id: session.userId, status: 'active' });
    if (!user) { response.clearCookie('sp_refresh', { path: '/api/v1/auth' }); response.status(401).json({ success: false, error: { code: 'ACCOUNT_INACTIVE', message: 'Account is unavailable.' } }); return; }
    const nextToken = await newRefresh(String(user._id), session.familyId, request);
    session.replacedByHash = hash(nextToken); await session.save();
    setCookie(response, nextToken);
    response.json({ success: true, data: { accessToken: accessToken({ id: String(user._id), email: user.email }) } });
  } catch (error) { next(error); }
});

authRouter.post('/logout', async (request, response, next) => {
  try {
    const token = request.cookies?.sp_refresh as string | undefined;
    if (token) await RefreshSession.updateOne({ tokenHash: hash(token), revokedAt: null }, { $set: { revokedAt: new Date() } });
    response.clearCookie('sp_refresh', { path: '/api/v1/auth' });
    response.status(204).send();
  } catch (error) { next(error); }
});

authRouter.get('/me', authenticate, async (request, response, next) => {
  try {
    const auth = (request as AuthRequest).auth!;
    const user = await User.findById(auth.userId).select('_id email fullName status createdAt').lean();
    const memberships = await Membership.find({ userId: auth.userId, status: 'active' }).populate('organizationId', 'name slug status').lean();
    response.json({ success: true, data: { user, organizations: organizations(memberships) } });
  } catch (error) { next(error); }
});
