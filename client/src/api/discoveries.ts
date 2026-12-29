import {
  type Discovery,
  discoverySchema,
  type Filters,
  type OpenedVia,
  previewSchema,
} from '@sonomad/shared';
import { json, request } from './request.ts';

export function createDiscovery(filters: Filters, signal: AbortSignal): Promise<Discovery> {
  return request(discoverySchema, '/discoveries', json('POST', { filters }, signal));
}

export function createSimilar(artistId: number, signal: AbortSignal): Promise<Discovery> {
  return request(discoverySchema, '/discoveries/similar', json('POST', { artistId }, signal));
}

export function getArtist(
  id: number,
  via: OpenedVia,
  signal: AbortSignal,
): Promise<Discovery> {
  return request(discoverySchema, `/artists/${id}?via=${via}`, { signal });
}

/** Returns a playable URL. Those of Deezer work only for a few minutes. */
export async function refreshPreview(trackId: number): Promise<string> {
  return (await request(previewSchema, `/tracks/${trackId}/refresh-preview`, json('POST'))).url;
}
