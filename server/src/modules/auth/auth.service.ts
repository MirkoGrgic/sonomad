import { avatarKeys, type User } from '@sonomad/shared';
import type { Pool } from '../../db/pool.ts';
import { withTransaction } from '../../db/transaction.ts';
import { AppError } from '../../errors.ts';
import { insertFavourites } from '../collections/collections.repository.ts';
import { findActiveUser, findCredentials, insertUser } from '../users/users.repository.ts';
import { withFreeEmail } from '../users/users.service.ts';
import { hashPassword, isPassword } from './passwords.ts';

/** Creates the account with its favourites and a random picture, which the user can change. */
export async function register(
  pool: Pool,
  { password, ...user }: { displayName: string; email: string; password: string },
): Promise<User> {
  const passwordHash = await hashPassword(password);
  const avatarKey = avatarKeys[Math.floor(Math.random() * avatarKeys.length)]!;
  return withFreeEmail(() =>
    withTransaction(pool, async (client) => {
      const id = await insertUser(client, { ...user, passwordHash, avatarKey });
      await insertFavourites(client, id);
      return (await findActiveUser(client, id))!;
    }),
  );
}

let decoy: Promise<string> | undefined;

export async function signIn(
  pool: Pool,
  { email, password }: { email: string; password: string },
): Promise<User> {
  const credentials = await findCredentials(pool, { email });
  // An unknown address takes as long as a wrong password, so the time does not tell them apart.
  const hash = credentials?.passwordHash ?? (await (decoy ??= hashPassword('no account')));
  const isCorrect = await isPassword(hash, password);
  if (!credentials || !isCorrect) {
    throw new AppError(401, 'BAD_CREDENTIALS', 'E-mail or password is not correct.');
  }
  const user = await findActiveUser(pool, credentials.id);
  if (!user) {
    throw new AppError(403, 'ACCOUNT_DEACTIVATED', 'This account has been deactivated.');
  }
  return user;
}
