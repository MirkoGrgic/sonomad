import { type AdminRegion, regionColorChangeSchema, regionNameSchema } from '@sonomad/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { changeRegion, deleteRegion, getRegion } from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';
import { ConfirmAction } from '../../components/ConfirmAction.tsx';
import { EditForm } from '../../components/EditForm.tsx';
import { EditRow } from '../../components/EditRow.tsx';
import { LinkButton } from '../../components/LinkButton.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useReturnFocus } from '../../lib/useReturnFocus.ts';
import { useSidebarColor } from './AdminApp.tsx';
import { useCountries, useRefresh } from './adminQueries.ts';
import { CheckList } from './CheckList.tsx';
import { BackLink, CountryName, SectionTitle } from './PageTitle.tsx';

export function RegionPage() {
  const id = Number(useParams().id);
  const { data, error } = useQuery({
    queryKey: ['admin', 'region', id],
    queryFn: ({ signal }) => getRegion(id, signal),
  });
  useSidebarColor(data?.color);
  return (
    <>
      <BackLink to="/admin/regions">Back to regions</BackLink>
      {error && <p role="alert">{messageOf(error)}</p>}
      {data && <RegionDetails key={data.id} region={data} />}
    </>
  );
}

type Part = 'name' | 'color' | 'countries' | 'deletion';

function RegionDetails({ region: { id, name, kind, color, countries } }: { region: AdminRegion }) {
  const refresh = useRefresh();
  const navigate = useNavigate();
  const all = useCountries();
  const [open, setOpen] = useState<Part | null>(null);
  const deletionButton = useReturnFocus(open === 'deletion');
  const countriesButton = useReturnFocus(open === 'countries');
  const close = () => setOpen(null);
  const save = async (change: Parameters<typeof changeRegion>[1]) => {
    await changeRegion(id, change);
    await refresh();
    close();
  };
  const row = (part: Part) => ({ isEditing: open === part, onEdit: () => setOpen(part) });

  return (
    <div className="max-w-230">
      <h2 className="font-display text-title leading-none font-extrabold wrap-anywhere text-(--region)">
        {name}
      </h2>
      <p className="mt-2 mb-6">{kind === 'main' ? 'Main region' : 'Extra region'}</p>
      <EditRow label="Name" value={name} {...row('name')}>
        <EditForm
          schema={regionNameSchema}
          action="Save"
          onCancel={close}
          onSubmit={save}
          fields={(field) => (
            <TextField label="Name" defaultValue={name} autoFocus {...field('name')} />
          )}
        />
      </EditRow>
      {color && (
        <EditRow
          label="Colour"
          value={
            <span className="flex items-center gap-3">
              <span className="size-6 shrink-0" style={{ backgroundColor: color }} />
              {color}
            </span>
          }
          {...row('color')}
        >
          <EditForm
            schema={regionColorChangeSchema}
            action="Save"
            onCancel={close}
            onSubmit={save}
            fields={(field) => (
              <TextField label="Colour" defaultValue={color} autoFocus {...field('color')} />
            )}
          />
        </EditRow>
      )}

      <section aria-label="Countries" className="mt-10">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-6">
          <SectionTitle>Countries</SectionTitle>
          {kind === 'extra' && open !== 'countries' && (
            <LinkButton ref={countriesButton} onClick={() => setOpen('countries')}>
              Choose countries
            </LinkButton>
          )}
        </div>
        {kind === 'main' && (
          <p className="mb-3">A country moves to another main region on its own page.</p>
        )}
        {open === 'countries' ? (
          <CheckList
            label="Countries"
            hidesLabel
            options={(all.data?.countries ?? []).map((country) => ({
              value: country.code,
              name: country.name,
              label: <CountryName country={country} />,
            }))}
            selected={countries.map((country) => country.code)}
            onSave={(countryCodes) => save({ countryCodes })}
            onCancel={close}
          />
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-6">
            {countries.map((country) => (
              <li key={country.code}>
                <Link
                  to={`/admin/countries/${country.code}`}
                  className="flex min-h-11 items-center underline-offset-4 hover:underline"
                >
                  <CountryName country={country} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {countries.length === 0 && open !== 'countries' && <p>No countries yet.</p>}
      </section>

      {kind === 'extra' && (
        <div className="mt-8">
          {open === 'deletion' ? (
            <ConfirmAction
              question={`Delete ${name}? Its countries stay. This cannot be undone.`}
              action="Delete region"
              onCancel={close}
              onConfirm={async () => {
                await deleteRegion(id);
                await navigate('/admin/regions', { replace: true });
                await refresh();
              }}
            />
          ) : (
            <LinkButton ref={deletionButton} onClick={() => setOpen('deletion')}>
              Delete region
            </LinkButton>
          )}
        </div>
      )}
    </div>
  );
}
