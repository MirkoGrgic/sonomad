import { messageOf } from '../../api/request.ts';
import { useRegions } from './adminQueries.ts';
import { DataTable, RowLink } from './DataTable.tsx';
import { PageTitle } from './PageTitle.tsx';

export function RegionsPage() {
  const { data, error } = useRegions();
  return (
    <>
      <PageTitle add={['/admin/regions/new', 'Add region']}>Regions</PageTitle>
      <p className="mb-4 max-w-170">
        Every country belongs to one main region, which gives it its colour. Extra regions are used
        only as filters.
      </p>
      {error && <p role="alert">{messageOf(error)}</p>}
      {data && (
        <DataTable
          label="Regions"
          rows={data.regions}
          keyOf={(region) => region.id}
          picture={({ color }) => (
            <span
              className="block size-12 border border-stripe-3"
              style={color ? { backgroundColor: color } : undefined}
            />
          )}
          columns={[
            {
              name: 'Name',
              cell: ({ id, name }) => <RowLink to={`/admin/regions/${id}`}>{name}</RowLink>,
            },
            { name: 'Kind', cell: ({ kind }) => (kind === 'main' ? 'Main' : 'Extra') },
            { name: 'Countries', width: 'w-35', cell: ({ countries }) => countries.length },
          ]}
        />
      )}
    </>
  );
}
