import type { Pool } from '../db/pool.ts';

/** Records the run of a step in `import_jobs`. Steps continue from the data that they stored. */
export async function recordJob(
  pool: Pool,
  step: string,
  work: () => Promise<Record<string, number>>,
): Promise<Record<string, number>> {
  // A run that was stopped with Ctrl+C could not record its end.
  await pool.query(
    `update import_jobs set status = 'failed', stats = '{"error": "interrupted"}'
     where step = $1 and status = 'running'`,
    [step],
  );
  const { rows } = await pool.query<{ id: number }>(
    `insert into import_jobs (step, status) values ($1, 'running') returning id`,
    [step],
  );
  const finish = (status: 'done' | 'failed', stats: object) =>
    pool.query(
      'update import_jobs set status = $2, stats = $3, finished_at = now() where id = $1',
      [rows[0]!.id, status, JSON.stringify(stats)],
    );
  try {
    const stats = await work();
    await finish('done', stats);
    return stats;
  } catch (error) {
    await finish('failed', { error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}
