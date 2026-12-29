import { type AdminCountry, countryDescriptionSchema } from '@sonomad/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { z } from 'zod';
import { changeCountry, getCountry } from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';
import { EditForm } from '../../components/EditForm.tsx';
import { EditRow } from '../../components/EditRow.tsx';
import { Select } from '../../components/Select.tsx';
import { TextArea } from '../../components/TextArea.tsx';
import { count } from '../../lib/text.ts';
import { useSidebarColor } from './AdminApp.tsx';
import { useRefresh, useRegions } from './adminQueries.ts';
import { CheckList } from './CheckList.tsx';
import { BackLink } from './PageTitle.tsx';

const regionSchema = z.strictObject({ regionId: z.coerce.number() });

export function CountryPage() {
  const code = useParams().code ?? '';
  const { data, error } = useQuery({
    queryKey: ['admin', 'country', code],
    queryFn: ({ signal }) => getCountry(code, signal),
  });
  useSidebarColor(data?.region.color);
  return (
    <>
      <BackLink to="/admin/countries">Back to countries</BackLink>
      {error && <p role="alert">{messageOf(error)}</p>}
      {data && <CountryDetails key={data.code} country={data} />}
    </>
  );
}

type Part = 'region' | 'extraRegions' | 'description';

function CountryDetails({ country }: { country: AdminCountry }) {
  const { code, name, region, extraRegions, description, artistCount } = country;
  const refresh = useRefresh();
  const regions = useRegions();
  const [open, setOpen] = useState<Part | null>(null);
  const close = () => setOpen(null);
  const save = async (change: Parameters<typeof changeCountry>[1]) => {
    await changeCountry(code, change);
    await refresh();
    close();
  };
  const row = (part: Part) => ({ isEditing: open === part, onEdit: () => setOpen(part) });
  const regionsOf = (kind: 'main' | 'extra') =>
    (regions.data?.regions ?? [])
      .filter((item) => item.kind === kind)
      .map((item) => ({ value: item.id, name: item.name }));

  return (
    <div className="max-w-230">
      <div className="flex items-center gap-4">
        <span className={`fi fi-${code.toLowerCase()} shrink-0 text-title`} aria-hidden />
        <h2 className="font-display text-title leading-none font-extrabold wrap-anywhere text-(--region)">
          {name}
        </h2>
      </div>
      <p className="mt-3 mb-6">
        {count(artistCount, 'published artist')}.{' '}
        <Link
          to={`/admin/artists?country=${code}`}
          className="underline underline-offset-4 hover:no-underline"
        >
          Show all artists of the country
        </Link>
      </p>
      <EditRow label="Main region" value={region.name} {...row('region')}>
        <EditForm
          schema={regionSchema}
          action="Save"
          onCancel={close}
          onSubmit={save}
          fields={(field) => (
            <Select
              key={regions.data ? 'ready' : 'loading'}
              label="Main region"
              options={regionsOf('main')}
              defaultValue={region.id}
              autoFocus
              {...field('regionId')}
            />
          )}
        />
      </EditRow>
      <EditRow
        label="Extra regions"
        value={extraRegions.map((item) => item.name).join(', ') || 'None'}
        {...row('extraRegions')}
      >
        <CheckList
          label="Extra regions"
          options={regionsOf('extra')}
          selected={extraRegions.map((item) => item.id)}
          onSave={(extraRegionIds) => save({ extraRegionIds })}
          onCancel={close}
        />
      </EditRow>
      <EditRow
        label="Description"
        value={
          <div className="font-normal">
            {description?.text ?? 'None'}
            {description && (
              <p className="mt-1 text-small">
                {description.source === 'admin' ? (
                  'Written by an administrator'
                ) : (
                  <a
                    href={description.url ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-4 hover:no-underline"
                  >
                    From Wikipedia
                  </a>
                )}
              </p>
            )}
          </div>
        }
        {...row('description')}
      >
        <EditForm
          schema={countryDescriptionSchema}
          action="Save"
          onCancel={close}
          onSubmit={save}
          fields={(field) => (
            <div>
              <TextArea
                label="Description"
                defaultValue={description?.text}
                autoFocus
                {...field('description')}
              />
              <p className="mt-1 text-small">
                Without a text, the next import takes the one from Wikipedia.
              </p>
            </div>
          )}
        />
      </EditRow>
    </div>
  );
}
