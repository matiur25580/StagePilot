import type { ErrorRequestHandler } from 'express';
import { HttpError } from '../utils/http-error.js';

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  void _next;

  const statusCode = error instanceof HttpError
    ? error.statusCode
    : typeof error === 'object' &&
        error !== null &&
        'statusCode' in error &&
        typeof error.statusCode === 'number'
      ? error.statusCode
      : 500;

  if (statusCode >= 500) {
    console.error(error);
  }

  const message =
    statusCode >= 500
      ? 'An unexpected error occurred.'
      : error instanceof Error
        ? error.message
        : 'The request could not be completed.';
  const code = error instanceof HttpError
    ? error.code
    : statusCode >= 500
      ? 'INTERNAL_SERVER_ERROR'
      : 'REQUEST_ERROR';

  response.status(statusCode).json({
    success: false,
    error: { code, message },
  });
};
