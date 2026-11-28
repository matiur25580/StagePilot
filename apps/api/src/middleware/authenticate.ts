import type { RequestHandler } from 'express';
import { User } from '../models/user.model.js';
import { HttpError } from '../utils/http-error.js';
import { verifyAccessToken } from '../utils/tokens.js';

export const authenticate: RequestHandler = async (request, _response, next) => {
  try {
    const header = request.header('authorization');
    if (!header?.startsWith('Bearer ')) {
      throw new HttpError(401, 'UNAUTHENTICATED', 'A valid access token is required.');
    }

    const payload = verifyAccessToken(header.slice(7).trim());
    const user = await User.findById(payload.sub).select('_id status');
    if (!user || user.status !== 'active') {
      throw new HttpError(401, 'UNAUTHENTICATED', 'A valid access token is required.');
    }

    request.auth = { userId: String(user._id) };
    next();
  } catch (error) {
    next(error instanceof HttpError ? error : new HttpError(401, 'INVALID_ACCESS_TOKEN', 'The access token is invalid or expired.'));
  }
};
