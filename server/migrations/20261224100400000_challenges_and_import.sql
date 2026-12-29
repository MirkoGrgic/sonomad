-- Up Migration

create table badge_artworks (
  key text primary key,
  name text not null,
  is_neutral boolean not null default false,
  created_at timestamptz not null default now()
);

create table challenges (
  id bigint generated always as identity primary key,
  slug text not null unique,
  title varchar(60) not null,
  description varchar(160) not null,
  rule_type text not null check (
    rule_type in (
      'countries_visited', 'region_countries', 'continent_countries',
      'main_genres_heard', 'subgenres_heard', 'regional_genres_heard',
      'genre_countries', 'listens_total', 'small_scene', 'long_haul',
      'similar_chain', 'collection_countries'
    )
  ),
  rule_params jsonb not null check (jsonb_typeof(rule_params) = 'object'),
  artwork_key text not null references badge_artworks (key),
  metal text not null check (metal in ('bronze', 'silver', 'gold')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index challenges_active_artwork_key on challenges (artwork_key, metal)
  where is_active;

-- No cascade on challenge_id: an earned challenge can be deactivated, not deleted.
create table user_badges (
  user_id bigint not null references users (id) on delete cascade,
  challenge_id bigint not null references challenges (id),
  earned_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, challenge_id)
);
create index user_badges_challenge_id_idx on user_badges (challenge_id);

create table import_jobs (
  id bigint generated always as identity primary key,
  step text not null,
  status text not null check (status in ('running', 'done', 'failed')),
  cursor jsonb,
  stats jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index import_jobs_step_idx on import_jobs (step, started_at);

create trigger challenges_updated_at before update on challenges
  for each row execute function set_updated_at();

-- Down Migration

drop table import_jobs, user_badges, challenges, badge_artworks;
