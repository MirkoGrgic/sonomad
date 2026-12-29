import {
  type CollectionDetails,
  collectionNameSchema,
  type Collections,
  type NewBadges,
} from '@sonomad/shared';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { Pool } from '../../db/pool.ts';
import { requireUser } from '../../middleware/currentUser.ts';
import { validate } from '../../middleware/validate.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';
import * as service from './collections.service.ts';

const id = z.coerce.number().int().positive();
const collectionSchema = z.object({ id });
const artistSchema = z.object({ id, artistId: id });

export function createCollectionsController(db: Pool, providers: ProviderName[]) {
  return {
    list: async (req: Request, res: Response<Collections>): Promise<void> => {
      const user = await requireUser(db, req);
      res.json(await service.listCollections(db, user.id, providers));
    },
    create: async (req: Request, res: Response<{ id: number }>): Promise<void> => {
      const user = await requireUser(db, req);
      const { name } = validate(collectionNameSchema, req.body);
      res.status(201).json({ id: await service.createCollection(db, user.id, name) });
    },
    show: async (req: Request, res: Response<CollectionDetails>): Promise<void> => {
      const user = await requireUser(db, req);
      const { id } = validate(collectionSchema, req.params);
      res.json(await service.getCollection(db, user.id, id, providers));
    },
    rename: async (req: Request, res: Response): Promise<void> => {
      const user = await requireUser(db, req);
      const { id } = validate(collectionSchema, req.params);
      const { name } = validate(collectionNameSchema, req.body);
      await service.renameCollection(db, user.id, id, name);
      res.status(204).end();
    },
    delete: async (req: Request, res: Response): Promise<void> => {
      const user = await requireUser(db, req);
      await service.deleteCollection(db, user.id, validate(collectionSchema, req.params).id);
      res.status(204).end();
    },
    addArtist: async (req: Request, res: Response<NewBadges>): Promise<void> => {
      const user = await requireUser(db, req);
      const { id, artistId } = validate(artistSchema, req.params);
      res.json({ badges: await service.addArtist(db, user.id, id, artistId) });
    },
    removeArtist: async (req: Request, res: Response): Promise<void> => {
      const user = await requireUser(db, req);
      const { id, artistId } = validate(artistSchema, req.params);
      await service.removeArtist(db, user.id, id, artistId);
      res.status(204).end();
    },
  };
}
