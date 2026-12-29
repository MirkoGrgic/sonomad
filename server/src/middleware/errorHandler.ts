import type { ErrorResponse } from '@sonomad/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../errors.ts';

export const notFound: RequestHandler = () => {
  throw new AppError(404, 'NOT_FOUND', 'This address does not exist.');
};

/** Turns every error into the common error format of the API. */
export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const known = toAppError(error);
  // Details of unexpected errors go only to the log.
  if (known.status >= 500) req.log.error({ err: error }, 'Request failed');

  const body: ErrorResponse = {
    error: {
      code: known.code,
      message: known.message,
      ...(known.fields ? { fields: known.fields } : {}),
    },
  };
  res.status(known.status).json(body);
};

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (isBadRequest(error)) {
    return new AppError(400, 'VALIDATION_ERROR', 'The request could not be read.');
  }
  return new AppError(500, 'INTERNAL', 'Something went wrong. Try again.');
}

/** Express and its body parser mark requests that the client must correct with a 4xx status. */
function isBadRequest(error: unknown): boolean {
  if (!(error instanceof Error) || !('status' in error)) return false;
  return typeof error.status === 'number' && error.status >= 400 && error.status < 500;
}
