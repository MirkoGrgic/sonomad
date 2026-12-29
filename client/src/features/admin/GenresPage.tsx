import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getGenres } from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';
import { Select } from '../../components/Select.tsx';
import { sentenceCase } from '../../lib/text.ts';
import { useListAddress } from './adminQueries.ts';
import { DataTable, Pages, RowLink } from './DataTable.tsx';
import { PageTitle } from './PageTitle.tsx';
import { SearchField } from './SearchField.tsx';

export function GenresPage() {
  const { query, page, value, set } = useListAddress(['q', 'main']);
  const { data, error } = useQuery({
    queryKey: ['admin', 'genres', query],
    queryFn: ({ signal }) => getGenres(query, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageTitle add={['/admin/genres/new', 'Add genre']}>Genres</PageTitle>
      <div className="mb-4 flex flex-wrap gap-4">
        <SearchField label="Search by name" value={value('q')} onChange={(q) => set('q', q)} />
        <Select
          label="Main genre"
          hidesLabel
          className="w-60"
          empty="All main genres"
          options={(data?.mainGenres ?? []).map(({ id, name }) => ({ value: id, name }))}
          value={value('main')}
          onChange={(event) => set('main', event.target.value)}
        />
      </div>
      {error && <p role="alert">{messageOf(error)}</p>}
      {data && (
        <>
          <DataTable
            label="Genres"
            rows={data.genres}
            keyOf={(genre) => genre.id}
            columns={[
              {
                name: 'Name',
                cell: ({ id, name }) => (
                  <RowLink to={`/admin/genres/${id}`}>{sentenceCase(name)}</RowLink>
                ),
              },
              { name: 'Belongs to', cell: ({ parent }) => parent?.name ?? 'Main genre' },
              { name: 'Home region', cell: ({ homeRegion }) => homeRegion?.name ?? 'None' },
              {
                name: 'Artists',
                width: 'w-30',
                cell: ({ artistCount }) => artistCount.toLocaleString('en'),
              },
            ]}
          />
          <Pages {...data} page={page} onChange={(next) => set('page', next)} />
        </>
      )}
    </>
  );
}
