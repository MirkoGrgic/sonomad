-- Up Migration

alter table artist_genres drop constraint artist_genres_source_check;
alter table artist_genres add constraint artist_genres_source_check
  check (source in ('musicbrainz', 'deezer', 'itunes', 'admin'));

-- Down Migration

delete from artist_genres where source = 'deezer';
alter table artist_genres drop constraint artist_genres_source_check;
alter table artist_genres add constraint artist_genres_source_check
  check (source in ('musicbrainz', 'itunes', 'admin'));
