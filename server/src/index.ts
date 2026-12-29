import { pino } from 'pino';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createPool } from './db/pool.ts';
import { runCli } from './lib/runCli.ts';
import { createProviders } from './providers/index.ts';

await runCli(async () => {
  const config = loadConfig();
  const logger = pino();
  const pool = createPool(config.DATABASE_URL);
  // A lost idle connection must not stop the server. The pool opens a new one.
  pool.on('error', (error) => logger.error({ err: error }, 'Database connection lost'));

  try {
    await pool.query('select 1');
  } catch (error) {
    await pool.end();
    throw error;
  }

  // Only this computer can connect.
  const providers = createProviders(config, { attempts: 2 });
  const app = createApp({ pool, logger, config, providers });
  const server = app.listen(config.API_PORT, 'localhost', (error) => {
    if (error) {
      logger.fatal({ err: error }, 'The server could not start');
      process.exitCode = 1;
      void pool.end();
      return;
    }
    logger.info(`Listening on http://localhost:${config.API_PORT}`);
  });

  const stop = () => server.close(() => void pool.end());
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
});
