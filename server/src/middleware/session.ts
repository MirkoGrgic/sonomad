import connectPgSimple from 'connect-pg-simple';
import type { RequestHandler } from 'express';
import session from 'express-session';
import type { Pool } from '../db/pool.ts';

declare module 'express-session' {
  interface SessionData {
    /** Artists shown to a guest. The one seen longest ago comes first. */
    seenArtists: number[];
    /** Missing for a guest. */
    userId: number;
  }
}

export const SESSION_COOKIE = 'sonomad.sid';
const FOURTEEN_DAYS = 14 * 24 * 60 * 60 * 1000;

export function createSession(pool: Pool, secret: string, secure: boolean): RequestHandler {
  const PgStore = connectPgSimple(session);
  return session({
    name: SESSION_COOKIE,
    secret,
    store: new PgStore({ pool, tableName: 'session' }),
    // Visitors who only look at the globe get no session.
    saveUninitialized: false,
    resave: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure, maxAge: FOURTEEN_DAYS },
  });
}
