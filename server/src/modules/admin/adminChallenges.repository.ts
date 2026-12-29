import type { AdminChallenge, ArtworkKey, ChallengeRule, Metal } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';

const select = `select c.id, c.title, c.description, c.artwork_key as "artworkKey", c.metal,
    c.rule_type as "ruleType", (c.rule_params ->> 'amount')::int as amount,
    -- A region that was deleted keeps its slug, so that the mistake can be seen.
    case when c.rule_params ? 'region' then json_build_object(
      'slug', c.rule_params ->> 'region',
      'name', coalesce((select name from regions where slug = c.rule_params ->> 'region'),
        c.rule_params ->> 'region')) end as region,
    c.rule_params ->> 'continent' as continent,
    c.is_active as "isActive",
    (select count(*) from user_badges b where b.challenge_id = c.id) as "earnedCount"
  from challenges c`;

export async function findChallenges(db: Queryable): Promise<AdminChallenge[]> {
  const { rows } = await db.query<AdminChallenge>(`${select} order by c.id`);
  return rows;
}

export async function findChallenge(
  db: Queryable,
  id: number,
): Promise<AdminChallenge | undefined> {
  const { rows } = await db.query<AdminChallenge>(`${select} where c.id = $1`, [id]);
  return rows[0];
}

const paramsOf = ({ amount, region, continent }: ChallengeRule) =>
  JSON.stringify({ amount, region, continent });

export async function insertChallenge(
  db: Queryable,
  challenge: {
    slug: string;
    title: string;
    description: string;
    rule: ChallengeRule;
    artworkKey: ArtworkKey;
    metal: Metal;
  },
): Promise<number> {
  const { slug, title, description, rule, artworkKey, metal } = challenge;
  const { rows } = await db.query<{ id: number }>(
    `insert into challenges
       (slug, title, description, rule_type, rule_params, artwork_key, metal)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [slug, title, description, rule.ruleType, paramsOf(rule), artworkKey, metal],
  );
  return rows[0]!.id;
}

/** Values that are missing stay as they are. */
export async function updateChallenge(
  db: Queryable,
  id: number,
  change: {
    title?: string | undefined;
    description?: string | undefined;
    rule?: ChallengeRule | undefined;
    artwork?: { artworkKey: ArtworkKey; metal: Metal } | undefined;
    isActive?: boolean | undefined;
  },
): Promise<void> {
  const { title, description, rule, artwork, isActive } = change;
  await db.query(
    `update challenges set
       title = coalesce($2, title),
       description = coalesce($3, description),
       rule_type = coalesce($4, rule_type),
       rule_params = coalesce($5, rule_params),
       artwork_key = coalesce($6, artwork_key),
       metal = coalesce($7, metal),
       is_active = coalesce($8, is_active)
     where id = $1`,
    [
      id,
      title ?? null,
      description ?? null,
      rule?.ruleType ?? null,
      rule ? paramsOf(rule) : null,
      artwork?.artworkKey ?? null,
      artwork?.metal ?? null,
      isActive ?? null,
    ],
  );
}

export async function deleteChallenge(db: Queryable, id: number): Promise<void> {
  await db.query(
    `insert into deleted_items (kind, key) select 'challenge', slug from challenges where id = $1
     on conflict do nothing`,
    [id],
  );
  await db.query('delete from challenges where id = $1', [id]);
}

export async function isRegion(db: Queryable, slug: string): Promise<boolean> {
  const { rowCount } = await db.query('select 1 from regions where slug = $1', [slug]);
  return rowCount === 1;
}
