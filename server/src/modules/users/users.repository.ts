import type { AvatarKey, User } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';

const columns = `id, email, display_name as "displayName", avatar_key as "avatarKey", role`;

export interface Credentials {
  id: number;
  passwordHash: string;
  isActive: boolean;
}

export async function findActiveUser(db: Queryable, id: number): Promise<User | undefined> {
  const { rows } = await db.query<User>(
    `select ${columns} from users where id = $1 and is_active`,
    [id],
  );
  return rows[0];
}

export async function findCredentials(
  db: Queryable,
  by: { email: string } | { id: number },
): Promise<Credentials | undefined> {
  const [column, value] = 'email' in by ? ['email', by.email] : ['id', by.id];
  const { rows } = await db.query<Credentials>(
    `select id, password_hash as "passwordHash", is_active as "isActive"
     from users where ${column} = $1`,
    [value],
  );
  return rows[0];
}

export async function insertUser(
  db: Queryable,
  user: { email: string; passwordHash: string; displayName: string; avatarKey: AvatarKey },
): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `insert into users (email, password_hash, display_name, avatar_key)
     values ($1, $2, $3, $4) returning id`,
    [user.email, user.passwordHash, user.displayName, user.avatarKey],
  );
  return rows[0]!.id;
}

interface UserValues {
  email?: string | undefined;
  displayName?: string | undefined;
  avatarKey?: AvatarKey | undefined;
  passwordHash?: string | undefined;
}

/** Values that are missing stay as they are. */
export async function updateUser(
  db: Queryable,
  id: number,
  change: UserValues,
): Promise<User> {
  const { rows } = await db.query<User>(
    `update users set
       email = coalesce($2, email),
       display_name = coalesce($3, display_name),
       avatar_key = coalesce($4, avatar_key),
       password_hash = coalesce($5, password_hash)
     where id = $1 returning ${columns}`,
    [
      id,
      change.email ?? null,
      change.displayName ?? null,
      change.avatarKey ?? null,
      change.passwordHash ?? null,
    ],
  );
  return rows[0]!;
}

/** Collections, history, stamps and badges go with the user. */
export async function isLastAdministrator(db: Queryable, id: number): Promise<boolean> {
  const { rows } = await db.query<{ id: number }>(
    `select id from users where role = 'admin' and is_active`,
  );
  return rows.length === 1 && rows[0]!.id === id;
}

export async function deleteUser(db: Queryable, id: number): Promise<void> {
  await db.query('delete from users where id = $1', [id]);
}

/** Signs the user out everywhere, or everywhere else. */
export async function deleteSessions(
  db: Queryable,
  userId: number,
  exceptSession: string | null,
): Promise<void> {
  await db.query(
    `delete from session
     where sess ->> 'userId' = $1::text and ($2::text is null or sid <> $2)`,
    [userId, exceptSession],
  );
}
