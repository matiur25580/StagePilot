import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

export interface AuthRequest extends Request {
  auth?: { userId: string; email: string; fullName: string };
}

export async function authenticate(request: Request, response: Response, next: NextFunction) {
  const header = request.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    response.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } });
    return;
  }
  try {
    const payload = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET, { issuer: 'stagepilot', audience: 'stagepilot-api' }) as jwt.JwtPayload;
    if (payload.typ !== 'access' || typeof payload.sub !== 'string' || typeof payload.email !== 'string') throw new Error('Invalid access token');
    const user = await User.findById(payload.sub).select('_id email fullName status').lean();
    if (!user || user.status !== 'active') throw new Error('Account is inactive');
    (request as AuthRequest).auth = { userId: String(user._id), email: user.email, fullName: user.fullName };
    next();
  } catch {
    response.status(401).json({ success: false, error: { code: 'INVALID_TOKEN', message: 'Access token is invalid or expired.' } });
  }
}
