import {
  type CurrentUser,
  currentUserSchema,
  type MyBadges,
  myBadgesSchema,
  type Passport,
  passportSchema,
  type UserChange,
} from '@sonomad/shared';
import { z } from 'zod';
import { json, request } from './request.ts';

const nothing = z.undefined();

export function getCurrentUser(signal: AbortSignal): Promise<CurrentUser> {
  return request(currentUserSchema, '/me', { signal });
}

export function signIn(body: { email: string; password: string }): Promise<CurrentUser> {
  return request(currentUserSchema, '/auth/sign-in', json('POST', body));
}

export function register(body: {
  displayName: string;
  email: string;
  password: string;
}): Promise<CurrentUser> {
  return request(currentUserSchema, '/auth/register', json('POST', body));
}

export function signOut(): Promise<undefined> {
  return request(nothing, '/auth/sign-out', json('POST'));
}

export function changeUser(change: UserChange): Promise<CurrentUser> {
  return request(currentUserSchema, '/me', json('PATCH', change));
}

export function changePassword(body: {
  currentPassword: string;
  newPassword: string;
}): Promise<undefined> {
  return request(nothing, '/me/password', json('PUT', body));
}

export function clearHistory(): Promise<undefined> {
  return request(nothing, '/me/discoveries', json('DELETE'));
}

export function getPassport(signal: AbortSignal): Promise<Passport> {
  return request(passportSchema, '/me/passport', { signal });
}

export function getMyBadges(signal: AbortSignal): Promise<MyBadges> {
  return request(myBadgesSchema, '/me/badges', { signal });
}

export function deleteAccount(body: { password: string }): Promise<undefined> {
  return request(nothing, '/me', json('DELETE', body));
}
