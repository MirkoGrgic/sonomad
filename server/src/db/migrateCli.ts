import { loadDatabaseUrl } from '../config.ts';
import { runCli } from '../lib/runCli.ts';
import { migrate } from './migrate.ts';

// Usage: npm run db:migrate [-- down [count]]
await runCli(async () => {
  const [direction = 'up', countText] = process.argv.slice(2);
  const count = countText === undefined ? undefined : Number(countText);
  if (direction !== 'up' && direction !== 'down') {
    throw new Error(`Unknown direction "${direction}". Use "up" or "down".`);
  }
  if (count !== undefined && !(Number.isInteger(count) && count > 0)) {
    throw new Error('The number of migrations must be a positive whole number.');
  }

  const names = await migrate(loadDatabaseUrl(), {
    direction,
    ...(count === undefined ? {} : { count }),
  });
  const verb = direction === 'up' ? 'Applied' : 'Reverted';
  console.log(names.length > 0 ? `${verb}:\n  ${names.join('\n  ')}` : 'Nothing to migrate.');
});
