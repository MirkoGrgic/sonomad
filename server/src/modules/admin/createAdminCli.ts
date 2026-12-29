import { registerSchema } from '@sonomad/shared';
import { loadDatabaseUrl } from '../../config.ts';
import { createPool } from '../../db/pool.ts';
import { runCli } from '../../lib/runCli.ts';
import { ask, askSecret } from '../../lib/terminal.ts';
import { register } from '../auth/auth.service.ts';
import { findCredentials } from '../users/users.repository.ts';
import { updateAccess } from './adminUsers.repository.ts';

/** Creates an administrator, or gives the role to an existing account. */
await runCli(async () => {
  if (!process.stdin.isTTY) throw new Error('Run this command in a terminal.');
  const pool = createPool(loadDatabaseUrl());
  try {
    const email = await ask('E-mail: ');
    let id = (await findCredentials(pool, { email }))?.id;
    if (id === undefined) {
      const displayName = await ask('Display name: ');
      const password = await askSecret('Password, at least 8 characters: ');
      const input = registerSchema.safeParse({ email, displayName, password });
      if (!input.success) {
        console.error(input.error.issues.map((issue) => issue.message).join('\n'));
        process.exitCode = 1;
        return;
      }
      ({ id } = await register(pool, input.data));
    }
    await updateAccess(pool, id, { role: 'admin', isActive: true });
    console.log(`${email} is an administrator. Sign in to the app and open "Admin".`);
  } finally {
    await pool.end();
  }
});
