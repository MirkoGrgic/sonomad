import {
  type Badge,
  type CollectionDetails,
  collectionDetailsSchema,
  type Collections,
  collectionsSchema,
  newBadgesSchema,
} from '@sonomad/shared';
import { z } from 'zod';
import { json, request } from './request.ts';

const nothing = z.undefined();

export function getCollections(signal?: AbortSignal): Promise<Collections> {
  return request(collectionsSchema, '/collections', signal ? { signal } : {});
}

export function getCollection(id: number, signal: AbortSignal): Promise<CollectionDetails> {
  return request(collectionDetailsSchema, `/collections/${id}`, { signal });
}

/** Returns the ID of the new collection. */
export async function createCollection(name: string): Promise<number> {
  const schema = z.object({ id: z.number() });
  return (await request(schema, '/collections', json('POST', { name }))).id;
}

export function renameCollection(id: number, name: string): Promise<undefined> {
  return request(nothing, `/collections/${id}`, json('PATCH', { name }));
}

export function deleteCollection(id: number): Promise<undefined> {
  return request(nothing, `/collections/${id}`, json('DELETE'));
}

/** Returns the badges that the user gets for the collection. */
export async function setSaved(id: number, artistId: number, isSaved: boolean): Promise<Badge[]> {
  const path = `/collections/${id}/artists/${artistId}`;
  if (isSaved) return (await request(newBadgesSchema, path, json('PUT'))).badges;
  await request(nothing, path, json('DELETE'));
  return [];
}
