import {
  type Discovery,
  discoveryRequestSchema,
  openArtistQuerySchema,
  similarRequestSchema,
} from '@sonomad/shared';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { Queryable } from '../../db/pool.ts';
import { findSession } from '../../middleware/currentUser.ts';
import { validate } from '../../middleware/validate.ts';
import { type DiscoveredVia, findSeen, saveDiscovery } from './history.repository.ts';
import {
  discover,
  type DiscoveryOptions,
  discoverSimilar,
  openArtist,
} from './discovery.service.ts';

const MAX_SEEN = 500;
const parametersSchema = z.object({ id: z.coerce.number().int().positive() });

export function createDiscoveryController(db: Queryable, options: DiscoveryOptions) {
  /**
   * The history of a user is in the database and that of a guest in the session. After signing in,
   * the artists seen as a guest stay in the session, so they do not come again during the visit.
   */
  async function seenBy(req: Request): Promise<number[]> {
    const asGuest = req.session.seenArtists ?? [];
    const user = await findSession(db, req);
    if (!user) return asGuest;
    const stored = await findSeen(db, user.id);
    const known = new Set(stored);
    return [...asGuest.filter((id) => !known.has(id)), ...stored];
  }

  /** Remembers the artist as the one seen last and sends it. */
  async function show(
    req: Request,
    res: Response<Discovery>,
    discovery: Discovery,
    via: DiscoveredVia,
  ): Promise<void> {
    const { id } = discovery.artist;
    const user = await findSession(db, req);
    if (user) {
      await saveDiscovery(db, user.id, id, via);
    } else {
      const others = (req.session.seenArtists ?? []).filter((other) => other !== id);
      req.session.seenArtists = [...others, id].slice(-MAX_SEEN);
    }
    res.json(discovery);
  }

  return {
    create: async (req: Request, res: Response<Discovery>): Promise<void> => {
      const { filters } = validate(discoveryRequestSchema, req.body);
      const discovery = await discover(db, filters, await seenBy(req), options);
      await show(req, res, discovery, filters.country ? 'country' : 'random');
    },
    similar: async (req: Request, res: Response<Discovery>): Promise<void> => {
      const { artistId } = validate(similarRequestSchema, req.body);
      const discovery = await discoverSimilar(db, artistId, await seenBy(req), options);
      await show(req, res, discovery, 'similar');
    },
    open: async (req: Request, res: Response<Discovery>): Promise<void> => {
      const { id } = validate(parametersSchema, req.params);
      const { via } = validate(openArtistQuerySchema, req.query);
      await show(req, res, await openArtist(db, id, options), via);
    },
  };
}
