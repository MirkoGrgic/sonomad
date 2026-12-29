import { type MapResponse, mapResponseSchema } from '@sonomad/shared';
import { request } from './request.ts';

export function getMap(signal?: AbortSignal): Promise<MapResponse> {
  return request(mapResponseSchema, '/map', signal ? { signal } : undefined);
}
