import { type Request, Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Pool } from '../../db/pool.ts';
import { AppError } from '../../errors.ts';
import { createAuthController } from './auth.controller.ts';

function emailOf(req: Request): string {
  const body: unknown = req.body;
  const email = typeof body === 'object' && body !== null && 'email' in body ? body.email : '';
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function createAuthRouter(pool: Pool): Router {
  const controller = createAuthController(pool);
  const limit = rateLimit({
    windowMs: 15 * 60_000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')} ${emailOf(req)}`,
    handler: () => {
      throw new AppError(429, 'RATE_LIMITED', 'Too many attempts. Try again in 15 minutes.');
    },
  });
  return Router()
    .post('/register', controller.register)
    .post('/sign-in', limit, controller.signIn)
    .post('/sign-out', controller.signOut);
}
