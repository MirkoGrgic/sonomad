import { type CurrentUser, registerSchema, signInSchema } from '@sonomad/shared';
import type { Request, Response } from 'express';
import type { Pool } from '../../db/pool.ts';
import { validate } from '../../middleware/validate.ts';
import { register, signIn } from './auth.service.ts';
import { endSession, startSession } from './sessions.ts';

export function createAuthController(pool: Pool) {
  return {
    register: async (req: Request, res: Response<CurrentUser>): Promise<void> => {
      const user = await register(pool, validate(registerSchema, req.body));
      await startSession(req, user.id);
      res.status(201).json({ user });
    },
    signIn: async (req: Request, res: Response<CurrentUser>): Promise<void> => {
      const user = await signIn(pool, validate(signInSchema, req.body));
      await startSession(req, user.id);
      res.json({ user });
    },
    signOut: async (req: Request, res: Response): Promise<void> => {
      await endSession(req, res);
      res.status(204).end();
    },
  };
}
