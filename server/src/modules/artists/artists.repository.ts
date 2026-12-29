import type { Discovery } from '@sonomad/shared';
import type { Queryable } from '../../db/pool.ts';
import type { ProviderName } from '../../providers/AudioProvider.ts';

/** A published artist with everything that the sidebar shows. */
export async function findDiscovery(
  db: Queryable,
  id: number,
  providers: ProviderName[],
): Promise<Discovery | undefined> {
  const { rows } = await db.query<Discovery>(
    `select
       json_build_object(
         'id', a.id, 'name', a.name, 'type', a.type,
         'genre', coalesce(
           (select g.name from artist_genres ag join genres g on g.id = ag.genre_id
            where ag.artist_id = a.id order by ag.weight desc, g.parent_id nulls last, g.name limit 1),
           main.name),
         'picture', case when a.image_url is not null then json_build_object(
           'url', a.image_url, 'credit', a.image_credit,
           'license', a.image_license, 'pageUrl', a.image_page_url) end,
         'description', case when a.description is not null then json_build_object(
           'text', a.description, 'source', a.description_source, 'url', a.description_url) end
       ) as artist,
       json_build_object(
         'code', c.code, 'name', c.name,
         'latitude', c.latitude::float8, 'longitude', c.longitude::float8,
         'region', json_build_object('slug', r.slug, 'name', r.name, 'color', r.color)
       ) as country,
       (select json_agg(json_build_object(
            'id', t.id, 'title', t.title, 'provider', t.provider, 'coverUrl', t.cover_url,
            'storeUrl', t.store_url, 'previewUrl', t.preview_url) order by t.position)
        from tracks t
        where t.artist_id = a.id and t.has_preview and t.provider = any($2::text[])) as tracks
     from artists a
     join countries c on c.code = a.country_code
     join regions r on r.id = c.main_region_id
     left join genres main on main.id = a.primary_genre_id
     where a.id = $1 and a.status = 'published'`,
    [id, providers],
  );
  return rows[0]?.tracks ? rows[0] : undefined;
}
