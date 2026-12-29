-- Up Migration

create table genres (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null,
  parent_id bigint references genres (id),
  home_region_id bigint references regions (id),
  musicbrainz_gid uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index genres_parent_id_idx on genres (parent_id);

create table genre_aliases (
  alias text primary key,
  genre_id bigint not null references genres (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index genre_aliases_genre_id_idx on genre_aliases (genre_id);

-- The tree has two levels: main genres and their subgenres.
create function check_genre_levels() returns trigger language plpgsql as $$
begin
  if new.parent_id is not null then
    if exists (select 1 from genres where id = new.parent_id and parent_id is not null)
      or new.parent_id = new.id then
      raise exception 'The parent of a genre must be a main genre' using errcode = 'check_violation';
    end if;
    if exists (select 1 from genres where parent_id = new.id) then
      raise exception 'A genre with subgenres must stay a main genre' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

create trigger genres_levels before insert or update of parent_id on genres
  for each row execute function check_genre_levels();
create trigger genres_updated_at before update on genres
  for each row execute function set_updated_at();

-- Down Migration

drop table genre_aliases, genres;
drop function check_genre_levels();
