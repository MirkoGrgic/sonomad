import {
  type ListenCompleted,
  listenCompletedSchema,
  type ListenStart,
  listenStartedSchema,
} from '@sonomad/shared';
import { json, request } from './request.ts';

/** Returns the ID of the listen. */
export const startListen = async (listen: ListenStart): Promise<number> =>
  (await request(listenStartedSchema, '/listens', json('POST', listen))).listenId;

export const completeListen = (id: number): Promise<ListenCompleted> =>
  request(listenCompletedSchema, `/listens/${id}/complete`, json('POST'));
