import { type AdminGenre, genreAliasSchema, genreNameSchema } from '@sonomad/shared';
import { IconPlus, IconX } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import {
  addAlias,
  changeGenre,
  deleteAlias,
  deleteGenre,
  getGenre,
  getGenres,
} from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';
import { Button } from '../../components/Button.tsx';
import { ConfirmAction } from '../../components/ConfirmAction.tsx';
import { EditForm } from '../../components/EditForm.tsx';
import { EditRow } from '../../components/EditRow.tsx';
import { LinkButton } from '../../components/LinkButton.tsx';
import { Select } from '../../components/Select.tsx';
import { TextField } from '../../components/TextField.tsx';
import { count, sentenceCase } from '../../lib/text.ts';
import { useReturnFocus } from '../../lib/useReturnFocus.ts';
import { useAction, useRefresh, useRegions } from './adminQueries.ts';
import { BackLink, SectionTitle } from './PageTitle.tsx';

const parentSchema = z.strictObject({ parentId: z.coerce.number() });
const homeRegionSchema = z.strictObject({
  homeRegionId: z.string().transform((id) => (id ? Number(id) : null)),
});

export function GenrePage() {
  const id = Number(useParams().id);
  const { data, error } = useQuery({
    queryKey: ['admin', 'genre', id],
    queryFn: ({ signal }) => getGenre(id, signal),
  });
  return (
    <>
      <BackLink to="/admin/genres">Back to genres</BackLink>
      {error && <p role="alert">{messageOf(error)}</p>}
      {data && <GenreDetails key={data.id} genre={data} />}
    </>
  );
}

type Part = 'name' | 'parent' | 'homeRegion' | 'alias' | 'deletion';

function GenreDetails({ genre }: { genre: AdminGenre }) {
  const { id, name, parent, homeRegion, artistCount, subgenreCount, aliases } = genre;
  const refresh = useRefresh();
  const navigate = useNavigate();
  const { run, error } = useAction();
  const regions = useRegions();
  const list = useQuery({
    queryKey: ['admin', 'genres', {}],
    queryFn: ({ signal }) => getGenres({}, signal),
  });
  const [open, setOpen] = useState<Part | null>(null);
  const deletionButton = useReturnFocus(open === 'deletion');
  const aliasButton = useReturnFocus(open === 'alias');
  const close = () => setOpen(null);
  const save = async (change: Promise<unknown>) => {
    await change;
    await refresh();
    close();
  };
  const row = (part: Part) => ({ isEditing: open === part, onEdit: () => setOpen(part) });

  return (
    <div className="max-w-230">
      <h2 className="font-display text-title leading-none font-extrabold wrap-anywhere">
        {sentenceCase(name)}
      </h2>
      <p className="mt-2 mb-6">
        {count(artistCount, 'artist')} in this genre.
        {!parent && ` It has ${count(subgenreCount, 'subgenre')}. `}
        {!parent && (
          <Link
            to={`/admin/genres?main=${id}`}
            className="underline underline-offset-4 hover:no-underline"
          >
            Show them
          </Link>
        )}
      </p>
      <EditRow label="Name" value={sentenceCase(name)} {...row('name')}>
        <EditForm
          schema={genreNameSchema}
          action="Save"
          onCancel={close}
          onSubmit={(values) => save(changeGenre(id, values))}
          fields={(field) => (
            <TextField label="Name" defaultValue={name} autoFocus {...field('name')} />
          )}
        />
      </EditRow>
      {parent && (
        <EditRow label="Main genre" value={parent.name} {...row('parent')}>
          <EditForm
            schema={parentSchema}
            action="Save"
            onCancel={close}
            onSubmit={(values) => save(changeGenre(id, values))}
            fields={(field) => (
              <Select
                key={list.data ? 'ready' : 'loading'}
                label="Main genre"
                options={(list.data?.mainGenres ?? []).map((item) => ({
                  value: item.id,
                  name: item.name,
                }))}
                defaultValue={parent.id}
                autoFocus
                {...field('parentId')}
              />
            )}
          />
        </EditRow>
      )}
      <EditRow label="Home region" value={homeRegion?.name ?? 'None'} {...row('homeRegion')}>
        <EditForm
          schema={homeRegionSchema}
          action="Save"
          onCancel={close}
          onSubmit={(values) => save(changeGenre(id, values))}
          fields={(field) => (
            <Select
              key={regions.data ? 'ready' : 'loading'}
              label="Home region"
              empty="None"
              options={(regions.data?.regions ?? [])
                .filter((region) => region.kind === 'main')
                .map((region) => ({ value: region.id, name: region.name }))}
              defaultValue={homeRegion?.id}
              autoFocus
              {...field('homeRegionId')}
            />
          )}
        />
      </EditRow>

      <section aria-label="Names in the sources" className="mt-10">
        <SectionTitle>Names in the sources</SectionTitle>
        <p className="mt-2 mb-3 max-w-170">
          Artists with one of these tags in MusicBrainz, or genres at the audio providers, get this
          genre in the next import.
        </p>
        <ul className="max-w-105">
          {aliases.map((alias) => (
            <li key={alias} className="flex items-center gap-4 border-t border-stripe-3">
              <span className="min-w-0 flex-1 wrap-anywhere">{alias}</span>
              <Button
                face="var(--color-bg)"
                ink="var(--color-text)"
                className="flex size-11 shrink-0 items-center justify-center"
                aria-label={`Remove ${alias}`}
                onClick={() => void run(() => deleteAlias(id, alias))}
              >
                <IconX size={20} aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        <div className="max-w-105 border-t border-stripe-3">
          {open === 'alias' ? (
            <div className="py-3">
              <EditForm
                schema={genreAliasSchema}
                action="Add name"
                onCancel={close}
                onSubmit={({ alias }) => save(addAlias(id, alias))}
                fields={(field) => (
                  <TextField label="Name" autoFocus autoComplete="off" {...field('alias')} />
                )}
              />
            </div>
          ) : (
            <button
              ref={aliasButton}
              type="button"
              onClick={() => setOpen('alias')}
              className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold underline-offset-4 hover:underline"
            >
              <IconPlus size={20} aria-hidden />
              Add name
            </button>
          )}
        </div>
      </section>
      <p role="alert" className="mt-3 empty:hidden">
        {error}
      </p>

      {parent && (
        <div className="mt-8">
          {open === 'deletion' ? (
            <ConfirmAction
              question={`Delete ${sentenceCase(name)}? ${count(artistCount, 'artist')} will no longer have it. This cannot be undone.`}
              action="Delete genre"
              onCancel={close}
              onConfirm={async () => {
                await deleteGenre(id);
                await navigate('/admin/genres', { replace: true });
                await refresh();
              }}
            />
          ) : (
            <LinkButton ref={deletionButton} onClick={() => setOpen('deletion')}>
              Delete genre
            </LinkButton>
          )}
        </div>
      )}
    </div>
  );
}
