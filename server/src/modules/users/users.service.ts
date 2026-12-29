import type { User, UserChange } from '@sonomad/shared';
import { isDuplicate } from '../../db/errors.ts';
import type { Pool } from '../../db/pool.ts';
import { withTransaction } from '../../db/transaction.ts';
import { AppError } from '../../errors.ts';
import { hashPassword, isPassword } from '../auth/passwords.ts';
import {
  deleteSessions,
  deleteUser,
  findCredentials,
  isLastAdministrator,
  updateUser,
} from './users.repository.ts';

/** Turns a second account with the same address into a message under the field. */
export async function withFreeEmail<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isDuplicate(error, 'users_email_key')) throw error;
    const message = 'This e-mail address already has an account.';
    throw new AppError(409, 'EMAIL_TAKEN', message, { email: message });
  }
}

async function checkPassword(
  pool: Pool,
  id: number,
  password: string,
  field: string,
): Promise<void> {
  const credentials = await findCredentials(pool, { id });
  if (credentials && (await isPassword(credentials.passwordHash, password))) return;
  const message = 'This password is not correct.';
  throw new AppError(401, 'BAD_CREDENTIALS', message, { [field]: message });
}

export async function changeUser(
  pool: Pool,
  id: number,
  { password, ...change }: UserChange,
): Promise<User> {
  if (change.email !== undefined) await checkPassword(pool, id, password ?? '', 'password');
  return withFreeEmail(() => updateUser(pool, id, change));
}

/** Other browsers are signed out, because someone else may know the old password. */
export async function changePassword(
  pool: Pool,
  id: number,
  { currentPassword, newPassword }: { currentPassword: string; newPassword: string },
  currentSession: string,
): Promise<void> {
  await checkPassword(pool, id, currentPassword, 'currentPassword');
  const passwordHash = await hashPassword(newPassword);
  await withTransaction(pool, async (client) => {
    await updateUser(client, id, { passwordHash });
    await deleteSessions(client, id, currentSession);
  });
}

export async function deleteAccount(pool: Pool, id: number, password: string): Promise<void> {
  await checkPassword(pool, id, password, 'password');
  await withTransaction(pool, async (client) => {
    if (await isLastAdministrator(client, id)) {
      const message = 'You are the only administrator. Give this role to another user first.';
      throw new AppError(403, 'FORBIDDEN', message);
    }
    await deleteUser(client, id);
    await deleteSessions(client, id, null);
  });
}
