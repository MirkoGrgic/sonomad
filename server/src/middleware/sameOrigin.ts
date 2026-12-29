import type { RequestHandler } from 'express';
import { AppError } from '../errors.ts';

/** Requests that change something must be JSON and come from the client of the app. */
export function sameOrigin(clientOrigin: string): RequestHandler {
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      next();
      return;
    }
    if (req.get('Origin') !== clientOrigin || !req.is('application/json')) {
      throw new AppError(403, 'FORBIDDEN', 'This request is not allowed.');
    }
    next();
  };
}
