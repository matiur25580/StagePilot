import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/authenticate.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';
import { REFRESH_COOKIE_NAME, login, logout, refreshSession, register } from '../services/auth.service.js';

export const authRouter = Router();

const credentialsSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(10).max(128),
});
const registrationSchema = credentialsSchema.extend({
  displayName: z.string().trim().min(2).max(100),
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Try again later.' } },
});

const cookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE === 'true',
  sameSite: 'strict' as const,
  path: '/api/v1/auth',
};

function setRefreshCookie(response: Parameters<Parameters<typeof authRouter.post>[1]>[1], token: string) {
  response.cookie(REFRESH_COOKIE_NAME, token, {
    ...cookieOptions,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(response: Parameters<Parameters<typeof authRouter.post>[1]>[1]) {
  response.clearCookie(REFRESH_COOKIE_NAME, cookieOptions);
}

authRouter.post('/register', authLimiter, asyncHandler(async (request, response) => {
  const parsed = registrationSchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Registration details are invalid.');
  const result = await register(parsed.data);
  setRefreshCookie(response, result.refreshToken);
  response.status(201).json({ success: true, data: { accessToken: result.accessToken, user: result.user } });
}));

authRouter.post('/login', authLimiter, asyncHandler(async (request, response) => {
  const parsed = credentialsSchema.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Login details are invalid.');
  const result = await login(parsed.data);
  setRefreshCookie(response, result.refreshToken);
  response.status(200).json({ success: true, data: { accessToken: result.accessToken, user: result.user } });
}));

authRouter.post('/refresh', authLimiter, asyncHandler(async (request, response) => {
  const result = await refreshSession(request.cookies?.[REFRESH_COOKIE_NAME] as string | undefined);
  setRefreshCookie(response, result.refreshToken);
  response.status(200).json({ success: true, data: { accessToken: result.accessToken, user: result.user } });
}));

authRouter.post('/logout', asyncHandler(async (request, response) => {
  await logout(request.cookies?.[REFRESH_COOKIE_NAME] as string | undefined);
  clearRefreshCookie(response);
  response.status(200).json({ success: true, data: { message: 'Signed out successfully.' } });
}));

authRouter.get('/me', authenticate, asyncHandler(async (request, response) => {
  const { User } = await import('../models/user.model.js');
  const user = await User.findById(request.auth?.userId).select('_id email displayName');
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'The account is unavailable.');
  response.status(200).json({ success: true, data: { user: { id: String(user._id), email: user.email, displayName: user.displayName } } });
}));
