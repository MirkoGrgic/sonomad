import type { ArtistStatus } from '@sonomad/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getArtists } from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';
import { Select } from '../../components/Select.tsx';
import { useCountries, useListAddress } from './adminQueries.ts';
import { DataTable, Pages, RowLink, RowPicture } from './DataTable.tsx';
import { CountryName, PageTitle } from './PageTitle.tsx';
import { SearchField } from './SearchField.tsx';

export const statusNames: Record<ArtistStatus, string> = {
  published: 'Published',
  review: 'In review',
  pending: 'Not published',
  hidden: 'Hidden',
};

export function ArtistsPage() {
  const { query, page, value, set } = useListAddress(['q', 'country', 'status']);
  const countries = useCountries();
  const { data, error } = useQuery({
    queryKey: ['admin', 'artists', query],
    queryFn: ({ signal }) => getArtists(query, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageTitle add={['/admin/artists/new', 'Add artist']}>Artists</PageTitle>
      <div className="mb-4 flex flex-wrap gap-4">
        <SearchField label="Search by name" value={value('q')} onChange={(q) => set('q', q)} />
        <Select
          label="Country"
          hidesLabel
          className="w-60"
          empty="All countries"
          options={(countries.data?.countries ?? []).map(({ code, name }) => ({
            value: code,
            name,
          }))}
          value={value('country')}
          onChange={(event) => set('country', event.target.value)}
        />
        <Select
          label="Status"
          hidesLabel
          className="w-50"
          empty="All statuses"
          options={Object.entries(statusNames).map(([key, name]) => ({ value: key, name }))}
          value={value('status')}
          onChange={(event) => set('status', event.target.value)}
        />
      </div>
      {error && <p role="alert">{messageOf(error)}</p>}
      {data && (
        <>
          <DataTable
            label="Artists"
            rows={data.artists}
            keyOf={(artist) => artist.id}
            picture={(artist) => <RowPicture url={artist.pictureUrl} />}
            columns={[
              {
                name: 'Name',
                cell: ({ id, name }) => <RowLink to={`/admin/artists/${id}`}>{name}</RowLink>,
              },
              {
                name: 'Country',
                cell: ({ country }) =>
                  country ? <CountryName country={country} /> : 'Not decided',
              },
              { name: 'Genre', cell: ({ genre }) => genre ?? 'None' },
              { name: 'Status', width: 'w-35', cell: ({ status }) => statusNames[status] },
            ]}
          />
          <Pages {...data} page={page} onChange={(next) => set('page', next)} />
        </>
      )}
    </>
  );
}
