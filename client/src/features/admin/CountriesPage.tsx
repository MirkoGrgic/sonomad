import { messageOf } from '../../api/request.ts';
import { plain } from '../../lib/text.ts';
import { useCountries, useListAddress } from './adminQueries.ts';
import { DataTable, RowLink } from './DataTable.tsx';
import { PageTitle } from './PageTitle.tsx';
import { SearchField } from './SearchField.tsx';

export function CountriesPage() {
  const { value, set } = useListAddress(['q']);
  const { data, error } = useCountries();
  const found = data?.countries.filter(({ name }) => plain(name).includes(plain(value('q'))));
  return (
    <>
      <PageTitle>Countries</PageTitle>
      <div className="mb-4">
        <SearchField label="Search by name" value={value('q')} onChange={(q) => set('q', q)} />
      </div>
      {error && <p role="alert">{messageOf(error)}</p>}
      {found && (
        <DataTable
          label="Countries"
          rows={found}
          keyOf={(country) => country.code}
          picture={({ code }) => (
            <span className={`fi fi-${code.toLowerCase()} text-large`} aria-hidden />
          )}
          columns={[
            {
              name: 'Name',
              cell: ({ code, name }) => <RowLink to={`/admin/countries/${code}`}>{name}</RowLink>,
            },
            {
              name: 'Main region',
              cell: ({ region }) => (
                <span className="flex items-center gap-3">
                  <span className="size-4 shrink-0" style={{ backgroundColor: region.color }} />
                  {region.name}
                </span>
              ),
            },
            {
              name: 'Extra regions',
              cell: ({ extraRegions }) =>
                extraRegions.map((region) => region.name).join(', ') || 'None',
            },
            {
              name: 'Published artists',
              width: 'w-40',
              cell: ({ artistCount }) => artistCount.toLocaleString('en'),
            },
          ]}
        />
      )}
    </>
  );
}
