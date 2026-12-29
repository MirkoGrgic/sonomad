import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type pg from 'pg';
import { from as copyFrom } from 'pg-copy-streams';
import { ConfigError } from '../config.ts';
import type { ImportContext, ImportStep } from './context.ts';
import { convertLines, type MbTable, mbTables } from './mbTables.ts';

/** Extracts the needed tables of the MusicBrainz dump and loads them into the schema `mb`. */
export const mbLoad: ImportStep = async ({ config, pool, log }) => {
  const dir = config.MB_DUMP_DIR;
  if (!dir) throw new ConfigError('Set MB_DUMP_DIR in server/.env to the folder with the dump.');

  // The archives are independent, and each uses one processor core.
  const archives = [...new Set(mbTables.map((table) => table.archive))];
  await Promise.all(archives.map((archive) => extract(dir, archive, log)));

  await pool.query('drop schema if exists mb cascade; create schema mb;');
  const stats: Record<string, number> = {};
  const loadNext = async (queue: MbTable[]): Promise<void> => {
    for (let table = queue.shift(); table; table = queue.shift()) {
      stats[table.name] = await loadTable(pool, join(dir, 'mbdump', table.name), table);
      log(`mb.${table.name}: ${stats[table.name]} rows`);
    }
  };
  const queue = [...mbTables];
  await Promise.all([loadNext(queue), loadNext(queue), loadNext(queue)]);

  log('Preparing indexes');
  await pool.query(prepareSql);
  return stats;
};

async function extract(dir: string, archive: string, log: ImportContext['log']): Promise<void> {
  const file = join(dir, archive);
  const marker = join(dir, 'mbdump', `.${archive}.done`);
  if (existsSync(marker)) return;
  if (!existsSync(file)) throw new ConfigError(`${file} does not exist.`);

  log(`Extracting ${archive}. This can take 15 minutes or more.`);
  mkdirSync(join(dir, 'mbdump'), { recursive: true });
  const members = mbTables
    .filter((table) => table.archive === archive)
    .map((table) => `mbdump/${table.name}`);
  // The tar of Windows. Git Bash has another one, which does not accept drive letters.
  const tar =
    process.platform === 'win32'
      ? join(process.env.SystemRoot ?? 'C:/Windows', 'System32', 'tar.exe')
      : 'bsdtar';
  // --fast-read stops after the last needed file.
  await run(tar, ['-x', '--fast-read', '-f', file, '-C', dir, ...members]);
  writeFileSync(marker, '');
  log(`Extracted ${archive}`);
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'inherit', 'inherit'] });
    child.once('error', reject);
    child.once('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} ended with code ${code}`)),
    );
  });
}

async function loadTable(pool: pg.Pool, file: string, table: MbTable): Promise<number> {
  const client = await pool.connect();
  try {
    // Unlogged tables load faster. After a crash of the database they are simply loaded again.
    await client.query(`create unlogged table mb.${table.name} (${table.definition})`);
    const target = client.query(copyFrom(`copy mb.${table.name} from stdin`));
    await pipeline(
      createReadStream(file, { encoding: 'utf8', highWaterMark: 1 << 20 }),
      async function* (chunks: AsyncIterable<string>) {
        let rest = '';
        for await (const chunk of chunks) {
          const lines = (rest + chunk).split('\n');
          rest = lines.pop()!;
          const output = convertLines(table, lines);
          if (output) yield output;
        }
        if (rest) throw new Error(`${file} is not complete`);
      },
      target,
    );
    return target.rowCount;
  } finally {
    client.release();
  }
}

const prepareSql = `
  create unlogged table mb.artist_link as
    select distinct l.entity0 as artist, u.kind, u.external_id
    from mb.l_artist_url l
    join mb.url u on u.id = l.entity1
    join mb.link on link.id = l.link and not link.ended;
  create unlogged table mb.area_wikidata as
    select distinct l.entity0 as area, u.external_id as entity_id
    from mb.l_area_url l
    join mb.url u on u.id = l.entity1 and u.kind = 'wikidata';
  -- 'part of' between areas: entity0 contains entity1.
  create unlogged table mb.area_part as
    select distinct l.entity0 as parent, l.entity1 as child
    from mb.l_area_area l
    join mb.link on link.id = l.link and not link.ended
    join mb.link_type t on t.id = link.link_type
      and t.gid = 'de7cc874-8b1b-3a05-8272-f3834c968fb7';
  create unlogged table mb.artist_name as
    select id as artist, normalised from mb.artist
    union
    select artist, normalised from mb.artist_alias;
  drop table mb.l_artist_url, mb.l_area_url, mb.l_area_area, mb.url, mb.link, mb.link_type;

  alter table mb.artist add primary key (id);
  alter table mb.area add primary key (id);
  create index on mb.artist (area);
  create index on mb.artist (begin_area);
  create index on mb.artist_alias (artist);
  create index on mb.artist_link (artist, kind);
  create index on mb.artist_link (kind, external_id);
  create index on mb.area_wikidata (entity_id);
  create index on mb.area_wikidata (area);
  create index on mb.area_part (parent);
  create index on mb.artist_name (normalised);
  create index on mb.artist_tag (artist);
  create index on mb.tag (normalised);
  alter table mb.tag add primary key (id);
  analyze;
`;
