import { promisify } from 'node:util';
import type { Request, Response } from 'express';
import { SESSION_COOKIE } from '../../middleware/session.ts';

/** The new session ID makes an ID that someone else has planted useless. */
export async function startSession(req: Request, userId: number): Promise<void> {
  const { seenArtists } = req.session;
  await promisify((done: (error?: unknown) => void) => req.session.regenerate(done))();
  if (seenArtists) req.session.seenArtists = seenArtists;
  req.session.userId = userId;
}

export async function endSession(req: Request, res: Response): Promise<void> {
  await promisify((done: (error?: unknown) => void) => req.session.destroy(done))();
  res.clearCookie(SESSION_COOKIE);
}
