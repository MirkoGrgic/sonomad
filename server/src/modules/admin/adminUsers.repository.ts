import type { AdminUser, AdminUserChange, AdminUsersQuery } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import { containing, findPage, type Page } from './list.ts';

const columns = `id, email, display_name as "displayName", avatar_key as "avatarKey", role,
  is_active as "isActive"`;

export function findUsers(
  db: Queryable,
  { q, page }: AdminUsersQuery,
): Promise<Page<AdminUser>> {
  return findPage(
    db,
    {
      select: columns,
      table: 'users u',
      where: `($1 = '%%' or email::text ilike $1
        or unaccent(display_name) ilike unaccent($1))`,
      order: `(role = 'admin') desc, display_name collate "unicode", id`,
    },
    [containing(q)],
    page,
  );
}

/** Waits for other changes of administrators, so that two of them cannot remove each other. */
export async function lockAdministrators(db: Queryable): Promise<number[]> {
  const { rows } = await db.query<{ id: number }>(
    `select id from users where role = 'admin' and is_active order by id for update`,
  );
  return rows.map((row) => row.id);
}

export async function updateAccess(
  db: Queryable,
  id: number,
  { role, isActive }: AdminUserChange,
): Promise<AdminUser | undefined> {
  const { rows } = await db.query<AdminUser>(
    `update users set role = coalesce($2, role), is_active = coalesce($3, is_active)
     where id = $1 returning ${columns}`,
    [id, role ?? null, isActive ?? null],
  );
  return rows[0];
}
