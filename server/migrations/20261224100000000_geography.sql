-- Up Migration

create function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table regions (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null unique,
  kind text not null check (kind in ('main', 'extra')),
  color char(7) check (color ~ '^#[0-9A-F]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Main regions colour the globe. Extra regions are used only as filters.
  check ((kind = 'main') = (color is not null)),
  -- Target of the foreign keys that also check the kind of region.
  unique (id, kind)
);

create table countries (
  code char(2) primary key check (code ~ '^[A-Z]{2}$'),
  numeric_code char(3) unique check (numeric_code ~ '^[0-9]{3}$'),
  name text not null unique,
  continent text not null check (
    continent in ('Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania')
  ),
  main_region_id bigint not null,
  -- Constant column: together with the foreign key it allows only main regions.
  main_region_kind text not null generated always as ('main') stored,
  latitude numeric(8, 5) not null check (latitude between -90 and 90),
  longitude numeric(8, 5) not null check (longitude between -180 and 180),
  description text,
  description_url text,
  description_source text check (description_source in ('wikipedia', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (main_region_id, main_region_kind) references regions (id, kind)
);
create index countries_main_region_id_idx on countries (main_region_id);

create table country_regions (
  country_code char(2) not null references countries (code) on delete cascade,
  region_id bigint not null,
  region_kind text not null generated always as ('extra') stored,
  created_at timestamptz not null default now(),
  primary key (country_code, region_id),
  foreign key (region_id, region_kind) references regions (id, kind) on delete cascade
);
create index country_regions_region_id_idx on country_regions (region_id);

create table country_overrides (
  source_code text primary key,
  target_country_code char(2) not null references countries (code),
  created_at timestamptz not null default now()
);

create trigger regions_updated_at before update on regions
  for each row execute function set_updated_at();
create trigger countries_updated_at before update on countries
  for each row execute function set_updated_at();

-- Down Migration

drop table country_overrides, country_regions, countries, regions;
drop function set_updated_at();
