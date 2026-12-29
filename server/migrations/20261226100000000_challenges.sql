-- Up Migration

-- A prepared challenge that an administrator deleted does not come back with the next seed.
alter table deleted_items drop constraint deleted_items_kind_check;
alter table deleted_items add constraint deleted_items_kind_check
  check (kind in ('artist', 'genre', 'genre_alias', 'region', 'challenge'));

-- Down Migration

delete from deleted_items where kind = 'challenge';
alter table deleted_items drop constraint deleted_items_kind_check;
alter table deleted_items add constraint deleted_items_kind_check
  check (kind in ('artist', 'genre', 'genre_alias', 'region'));
