import {
  accountDeletionSchema,
  type CurrentUser,
  type MyBadges,
  type Passport,
  passwordChangeSchema,
  userChangeSchema,
} from '@sonomad/shared';
import type { Request, Response } from 'express';
import type { Pool } from '../../db/pool.ts';
import { findSession, requireUser } from '../../middleware/currentUser.ts';
import { validate } from '../../middleware/validate.ts';
import { listBadges } from '../challenges/challenges.service.ts';
import { deleteDiscoveries } from '../discovery/history.repository.ts';
import { getPassport } from '../passport/passport.service.ts';
import { endSession } from '../auth/sessions.ts';
import { changePassword, changeUser, deleteAccount } from './users.service.ts';

export function createUsersController(pool: Pool) {
  return {
    show: async (req: Request, res: Response<CurrentUser>): Promise<void> => {
      res.json({ user: (await findSession(pool, req)) ?? null });
    },
    change: async (req: Request, res: Response<CurrentUser>): Promise<void> => {
      const { id } = await requireUser(pool, req);
      res.json({ user: await changeUser(pool, id, validate(userChangeSchema, req.body)) });
    },
    changePassword: async (req: Request, res: Response): Promise<void> => {
      const { id } = await requireUser(pool, req);
      await changePassword(pool, id, validate(passwordChangeSchema, req.body), req.sessionID);
      res.status(204).end();
    },
    delete: async (req: Request, res: Response): Promise<void> => {
      const { id } = await requireUser(pool, req);
      await deleteAccount(pool, id, validate(accountDeletionSchema, req.body).password);
      await endSession(req, res);
      res.status(204).end();
    },
    /** The artists can come again. Listens, stamps and badges stay. */
    clearHistory: async (req: Request, res: Response): Promise<void> => {
      const { id } = await requireUser(pool, req);
      await deleteDiscoveries(pool, id);
      delete req.session.seenArtists;
      res.status(204).end();
    },
    passport: async (req: Request, res: Response<Passport>): Promise<void> => {
      const { id } = await requireUser(pool, req);
      res.json(await getPassport(pool, id));
    },
    badges: async (req: Request, res: Response<MyBadges>): Promise<void> => {
      const { id } = await requireUser(pool, req);
      res.json(await listBadges(pool, id));
    },
  };
}
