import { loadDatabaseUrl } from '../config.ts';
import { runCli } from '../lib/runCli.ts';
import { loadChallenges } from './challengeData.ts';
import { loadGeography } from './geographyData.ts';
import { createPool } from './pool.ts';
import { seedChallenges, seedGeography } from './seed.ts';

await runCli(async () => {
  const pool = createPool(loadDatabaseUrl());
  try {
    const added = await seedGeography(pool, loadGeography());
    console.log(
      `Added ${added.regions} regions, ${added.countries} countries and ${added.overrides} overrides.`,
    );
    console.log(`Added ${await seedChallenges(pool, loadChallenges())} challenges.`);
  } finally {
    await pool.end();
  }
});
