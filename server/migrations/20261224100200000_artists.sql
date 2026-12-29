-- Up Migration

create table artists (
  id bigint generated always as identity primary key,
  mbid uuid unique,
  name text not null,
  sort_name text not null,
  type text check (type in ('solo', 'band')),
  country_code char(2) references countries (code),
  origin_city text,
  origin_status text not null default 'ok'
    check (origin_status in ('ok', 'needs_review', 'resolved')),
  begin_year int,
  description text,
  description_url text,
  description_source text check (description_source in ('wikipedia', 'generated', 'admin')),
  image_url text,
  image_credit text,
  image_license text,
  primary_genre_id bigint references genres (id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'published', 'review', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Second line of defence. The publishing service also checks the previews.
  check (
    status <> 'published'
    or (country_code is not null and origin_status in ('ok', 'resolved'))
  )
);
create index artists_country_code_idx on artists (country_code);
create index artists_primary_genre_id_idx on artists (primary_genre_id);
create index artists_published_idx on artists (country_code, primary_genre_id)
  where status = 'published';

create table artist_aliases (
  artist_id bigint not null references artists (id) on delete cascade,
  name text not null,
  normalised text not null,
  created_at timestamptz not null default now(),
  primary key (artist_id, normalised)
);
create index artist_aliases_normalised_idx on artist_aliases (normalised);

create table artist_genres (
  artist_id bigint not null references artists (id) on delete cascade,
  genre_id bigint not null references genres (id) on delete cascade,
  weight int not null check (weight >= 0),
  source text not null check (source in ('musicbrainz', 'itunes', 'admin')),
  created_at timestamptz not null default now(),
  primary key (artist_id, genre_id)
);
create index artist_genres_genre_id_idx on artist_genres (genre_id);

create table artist_origin_evidence (
  id bigint generated always as identity primary key,
  artist_id bigint not null references artists (id) on delete cascade,
  source text not null check (source in ('musicbrainz', 'wikidata')),
  city text,
  city_wikidata_id text,
  country_code char(2) references countries (code),
  created_at timestamptz not null default now(),
  unique (artist_id, source)
);

create table artist_providers (
  id bigint generated always as identity primary key,
  artist_id bigint not null references artists (id) on delete cascade,
  provider text not null check (provider in ('deezer', 'itunes')),
  external_id text not null,
  match_method text not null check (match_method in ('link', 'name', 'admin')),
  url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, external_id),
  unique (artist_id, provider)
);

create table tracks (
  id bigint generated always as identity primary key,
  artist_id bigint not null references artists (id) on delete cascade,
  provider text not null check (provider in ('deezer', 'itunes')),
  external_id text not null,
  title text not null,
  cover_url text,
  store_url text,
  has_preview boolean not null,
  preview_url text,
  preview_checked_at timestamptz,
  position int not null check (position between 1 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, external_id, artist_id),
  -- Deferrable, so that tracks can be reordered in one transaction.
  unique (artist_id, position) deferrable initially immediate,
  -- Deezer preview URLs expire and are never stored.
  check (provider <> 'deezer' or preview_url is null)
);

create trigger artists_updated_at before update on artists
  for each row execute function set_updated_at();
create trigger artist_providers_updated_at before update on artist_providers
  for each row execute function set_updated_at();
create trigger tracks_updated_at before update on tracks
  for each row execute function set_updated_at();

-- Down Migration

drop table tracks, artist_providers, artist_origin_evidence, artist_genres, artist_aliases, artists;
