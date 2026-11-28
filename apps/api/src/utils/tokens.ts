import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  typ: 'access';
}

export function createAccessToken(userId: string): string {
  return jwt.sign({ typ: 'access' }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: 'stagepilot-api',
    audience: 'stagepilot-web',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'stagepilot-api',
    audience: 'stagepilot-web',
  });
  if (typeof payload === 'string' || payload.typ !== 'access' || !payload.sub) {
    throw new Error('Invalid access token.');
  }
  return { sub: payload.sub, typ: 'access' };
}

export function createRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createSessionFamilyId(): string {
  return randomUUID();
}
