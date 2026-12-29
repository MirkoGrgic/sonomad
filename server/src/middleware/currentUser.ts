import type { User } from '@sonomad/shared';
import type { Request } from 'express';
import type { Queryable } from '../db/pool.ts';
import { AppError } from '../errors.ts';
import { findActiveUser } from '../modules/users/users.repository.ts';

const known = new WeakMap<Request, Promise<User | undefined>>();

/**
 * The signed-in user, or undefined for a guest. The account is read for every request, so a
 * deactivated or deleted user is signed out at once.
 */
export function findSession(db: Queryable, req: Request): Promise<User | undefined> {
  const { userId } = req.session;
  if (userId === undefined) return Promise.resolve(undefined);
  let user = known.get(req);
  if (!user) {
    user = findActiveUser(db, userId);
    known.set(req, user);
  }
  return user;
}

export async function requireUser(db: Queryable, req: Request): Promise<User> {
  const user = await findSession(db, req);
  if (!user) throw new AppError(401, 'NOT_SIGNED_IN', 'Sign in to continue.');
  return user;
}

export async function requireAdmin(db: Queryable, req: Request): Promise<User> {
  const user = await requireUser(db, req);
  if (user.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Only administrators can do this.');
  }
  return user;
}
