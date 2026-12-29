-- Up Migration

create extension if not exists citext;

create table users (
  id bigint generated always as identity primary key,
  email citext not null unique,
  password_hash text not null,
  display_name varchar(40) not null,
  avatar_key text,
  role text not null default 'user' check (role in ('user', 'admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Layout required by connect-pg-simple.
create table session (
  sid varchar primary key,
  sess json not null,
  expire timestamp(6) not null
);
create index session_expire_idx on session (expire);

create table collections (
  id bigint generated always as identity primary key,
  user_id bigint not null references users (id) on delete cascade,
  name varchar(60) not null,
  is_favourites boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index collections_user_name_key on collections (user_id, lower(name));
create unique index collections_one_favourites_key on collections (user_id) where is_favourites;

create table collection_artists (
  collection_id bigint not null references collections (id) on delete cascade,
  artist_id bigint not null references artists (id) on delete cascade,
  added_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (collection_id, artist_id)
);
create index collection_artists_artist_id_idx on collection_artists (artist_id);

create table discoveries (
  id bigint generated always as identity primary key,
  user_id bigint not null references users (id) on delete cascade,
  artist_id bigint not null references artists (id) on delete cascade,
  via text not null check (via in ('random', 'similar', 'country', 'link', 'collection')),
  discovered_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index discoveries_user_artist_idx on discoveries (user_id, artist_id);
create index discoveries_artist_id_idx on discoveries (artist_id);

create table listens (
  id bigint generated always as identity primary key,
  user_id bigint not null references users (id) on delete cascade,
  track_id bigint references tracks (id) on delete set null,
  artist_id bigint not null references artists (id) on delete cascade,
  country_code char(2) not null references countries (code),
  started_at timestamptz not null default now(),
  completed_at timestamptz check (completed_at >= started_at),
  via text not null check (via in ('random', 'similar', 'country', 'link', 'collection')),
  created_at timestamptz not null default now()
);
create index listens_user_completed_idx on listens (user_id, completed_at);
create index listens_track_id_idx on listens (track_id);
create index listens_artist_id_idx on listens (artist_id);

create table passport_stamps (
  user_id bigint not null references users (id) on delete cascade,
  country_code char(2) not null references countries (code),
  first_visited_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, country_code)
);

create trigger users_updated_at before update on users
  for each row execute function set_updated_at();
create trigger collections_updated_at before update on collections
  for each row execute function set_updated_at();

-- Down Migration

drop table passport_stamps, listens, discoveries, collection_artists, collections, session, users;
drop extension citext;
