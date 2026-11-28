import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { RefreshSession } from '../models/refresh-session.model.js';
import { User } from '../models/user.model.js';
import { HttpError } from '../utils/http-error.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { createAccessToken, createRefreshToken, hashRefreshToken } from '../utils/tokens.js';

export const REFRESH_COOKIE_NAME = 'stagepilot_rt';

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; displayName: string };
}

function safeUser(user: { _id: unknown; email: string; displayName: string }) {
  return { id: String(user._id), email: user.email, displayName: user.displayName };
}

async function issueSession(user: { _id: unknown; email: string; displayName: string }, familyId = randomUUID()): Promise<AuthResult> {
  const refreshToken = createRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  await RefreshSession.create({
    userId: user._id,
    tokenHash,
    familyId,
    expiresAt,
  });

  return {
    accessToken: createAccessToken(String(user._id)),
    refreshToken,
    user: safeUser(user),
  };
}

export async function register(input: { email: string; displayName: string; password: string }): Promise<AuthResult> {
  const email = input.email.trim().toLowerCase();
  if (await User.exists({ email })) {
    throw new HttpError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.');
  }

  let user;
  try {
    user = await User.create({
      email,
      displayName: input.displayName.trim(),
      passwordHash: await hashPassword(input.password),
    });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      throw new HttpError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.');
    }
    throw error;
  }
  return issueSession(user);
}

export async function login(input: { email: string; password: string }): Promise<AuthResult> {
  const email = input.email.trim().toLowerCase();
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || user.status !== 'active' || !(await verifyPassword(input.password, user.passwordHash))) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  return issueSession(user);
}

export async function refreshSession(presentedToken: string | undefined): Promise<AuthResult> {
  if (!presentedToken) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'A valid session is required.');
  }

  const tokenHash = hashRefreshToken(presentedToken);
  const existing = await RefreshSession.findOne({ tokenHash }).select('+tokenHash');
  if (!existing) {
    throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'The session is invalid or expired.');
  }

  if (existing.revokedAt) {
    await RefreshSession.updateMany({ familyId: existing.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    throw new HttpError(401, 'REFRESH_TOKEN_REUSE', 'The session has been revoked. Please sign in again.');
  }

  if (existing.expiresAt.getTime() <= Date.now()) {
    existing.revokedAt = new Date();
    await existing.save();
    throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'The session is invalid or expired.');
  }

  const nextToken = createRefreshToken();
  const nextHash = hashRefreshToken(nextToken);
  const rotated = await RefreshSession.findOneAndUpdate(
    { _id: existing._id, revokedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { revokedAt: new Date(), replacedByTokenHash: nextHash } },
    { new: true },
  );
  if (!rotated) {
    await RefreshSession.updateMany({ familyId: existing.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    throw new HttpError(401, 'REFRESH_TOKEN_REUSE', 'The session has been revoked. Please sign in again.');
  }

  const user = await User.findById(existing.userId);
  if (!user || user.status !== 'active') {
    await RefreshSession.updateMany({ familyId: existing.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    throw new HttpError(401, 'UNAUTHENTICATED', 'The account is unavailable.');
  }

  await RefreshSession.create({
    userId: user._id,
    tokenHash: nextHash,
    familyId: existing.familyId,
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
  });

  return {
    accessToken: createAccessToken(String(user._id)),
    refreshToken: nextToken,
    user: safeUser(user),
  };
}

export async function logout(presentedToken: string | undefined): Promise<void> {
  if (!presentedToken) return;
  const session = await RefreshSession.findOne({ tokenHash: hashRefreshToken(presentedToken) });
  if (session) {
    await RefreshSession.updateMany({ familyId: session.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }
}
