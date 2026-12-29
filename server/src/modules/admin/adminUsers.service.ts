import type { AdminUser, AdminUserChange } from '@sonomad/shared';
import type { Pool } from '../../db/pool.ts';
import { withTransaction } from '../../db/transaction.ts';
import { AppError } from '../../errors.ts';
import { deleteSessions } from '../users/users.repository.ts';
import { lockAdministrators, updateAccess } from './adminUsers.repository.ts';

/** Nobody can lock themselves out, so at least one administrator always remains. */
export function changeAccess(
  pool: Pool,
  adminId: number,
  id: number,
  change: AdminUserChange,
): Promise<AdminUser> {
  return withTransaction(pool, async (client) => {
    const administrators = await lockAdministrators(client);
    if (id === adminId) {
      throw new AppError(403, 'FORBIDDEN', 'You cannot change your own role or access.');
    }
    // The role may have been taken away while this request waited.
    if (!administrators.includes(adminId)) {
      throw new AppError(403, 'FORBIDDEN', 'Only administrators can do this.');
    }
    const user = await updateAccess(client, id, change);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'This user does not exist.');
    if (!user.isActive) await deleteSessions(client, id, null);
    return user;
  });
}
