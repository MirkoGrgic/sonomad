-- Up Migration

-- What an administrator deleted, so that the import does not add it again. The key is the
-- MusicBrainz ID of an artist, the slug of a genre or region, or the alias of a genre.
create table deleted_items (
  kind text not null check (kind in ('artist', 'genre', 'genre_alias', 'region')),
  key text not null,
  created_at timestamptz not null default now(),
  primary key (kind, key)
);

-- Search by name finds "Šaban" for "saban".
create extension if not exists unaccent;

-- Down Migration

drop extension unaccent;
drop table deleted_items;
