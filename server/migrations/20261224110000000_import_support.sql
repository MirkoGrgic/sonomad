-- Up Migration

-- Set when an administrator changes an artist. The import then skips the artist.
alter table artists add column is_edited boolean not null default false;

-- One row per attempt to match an artist with a provider, so that the import can continue.
create table artist_audio_checks (
  artist_id bigint not null references artists (id) on delete cascade,
  provider text not null check (provider in ('deezer', 'itunes')),
  method text not null check (method in ('link', 'name')),
  result text not null check (result in ('matched', 'none', 'ambiguous')),
  created_at timestamptz not null default now(),
  primary key (artist_id, provider, method)
);

-- The parts of a Wikidata entity that the import uses.
create table artist_wikidata (
  artist_id bigint primary key references artists (id) on delete cascade,
  entity_id text not null check (entity_id ~ '^Q[0-9]+$'),
  wikipedia_title text,
  image_file text,
  fetched_at timestamptz,
  created_at timestamptz not null default now()
);

-- Down Migration

drop table artist_wikidata, artist_audio_checks;
alter table artists drop column is_edited;
