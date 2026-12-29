import {
  type AdminArtist,
  artistCitySchema,
  type ArtistChange,
  artistCountrySchema,
  artistDescriptionSchema,
  artistNameSchema,
} from '@sonomad/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  changeArtist,
  changeProfile,
  deleteArtist,
  deleteTrack,
  getArtist,
} from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';
import { ConfirmAction } from '../../components/ConfirmAction.tsx';
import { EditForm } from '../../components/EditForm.tsx';
import { EditRow } from '../../components/EditRow.tsx';
import { LinkButton } from '../../components/LinkButton.tsx';
import { Select } from '../../components/Select.tsx';
import { TextArea } from '../../components/TextArea.tsx';
import { TextField } from '../../components/TextField.tsx';
import { sentenceCase } from '../../lib/text.ts';
import { useReturnFocus } from '../../lib/useReturnFocus.ts';
import { useAdminPlayer, useSidebarColor } from './AdminApp.tsx';
import { useAction, useCountries, useRefresh } from './adminQueries.ts';
import { GenrePicker } from './GenrePicker.tsx';
import { BackLink, CountryName, SectionTitle } from './PageTitle.tsx';
import { PreviewTracks } from './PreviewTracks.tsx';
import { ProfileSearch, providerNames } from './ProfileSearch.tsx';

type Part = 'name' | 'country' | 'city' | 'genres' | 'description' | 'deletion' | 'profile';

const methods = {
  link: 'linked in MusicBrainz',
  name: 'found by name',
  admin: 'chosen by an administrator',
};
const sources = {
  wikipedia: 'From Wikipedia',
  generated: 'Written by Sonomad from the other data',
  admin: 'Written by an administrator',
};

/** Why visitors can or cannot meet the artist. */
export function describeStatus({ status, isOriginUnclear, tracks }: AdminArtist): string {
  if (status === 'published') return 'Published. Visitors can discover this artist.';
  if (status === 'hidden') return 'Hidden. Visitors cannot discover this artist.';
  if (isOriginUnclear) return 'Not published. The country is not decided.';
  if (tracks.length === 0) return 'Not published. There are no tracks with a preview.';
  return 'Not published. The import has not chosen this artist among the 500 of the country. Any change here publishes the artist.';
}

export function ArtistPage() {
  const id = Number(useParams().id);
  const { data: artist, error } = useQuery({
    queryKey: ['admin', 'artist', id],
    queryFn: ({ signal }) => getArtist(id, signal),
  });
  useSidebarColor(artist?.country?.region.color);
  return (
    <>
      <BackLink to="/admin/artists">Back to artists</BackLink>
      {error && <p role="alert">{messageOf(error)}</p>}
      {artist && <ArtistDetails key={artist.id} artist={artist} />}
    </>
  );
}

function ArtistDetails({ artist }: { artist: AdminArtist }) {
  const { id, name, country, tracks, profile, description } = artist;
  const client = useQueryClient();
  const refresh = useRefresh();
  const navigate = useNavigate();
  const player = useAdminPlayer();
  const countries = useCountries();
  const { run, error } = useAction();
  const [open, setOpen] = useState<Part | null>(null);
  const [notice, setNotice] = useState('');
  const deletionButton = useReturnFocus(open === 'deletion');
  const profileButton = useReturnFocus(open === 'profile');
  const isHidden = artist.status === 'hidden';

  const edit = (part: Part) => {
    setNotice('');
    setOpen(part);
  };
  const close = () => setOpen(null);
  const store = async (changed: AdminArtist, text: string) => {
    client.setQueryData(['admin', 'artist', id], changed);
    setNotice(text);
    close();
    await refresh();
  };
  const change = async (values: ArtistChange) => store(await changeArtist(id, values), 'Saved.');
  const row = (part: Part) => ({ isEditing: open === part, onEdit: () => edit(part) });

  return (
    <div className="max-w-230">
      <header className="mb-8 flex flex-wrap items-start gap-7">
        {artist.pictureUrl && (
          <img src={artist.pictureUrl} alt="" className="size-45 shrink-0 bg-sea object-cover" />
        )}
        <div className="min-w-80 flex-1">
          <h2 className="font-display text-display leading-none font-extrabold wrap-anywhere text-(--region)">
            {name}
          </h2>
          <p className="mt-3 text-medium">{describeStatus(artist)}</p>
          {open === 'deletion' ? (
            <div className="mt-3">
              <ConfirmAction
                question={`Delete ${name}? The artist also disappears from collections and history. This cannot be undone.`}
                action="Delete artist"
                onCancel={close}
                onConfirm={async () => {
                  await deleteArtist(id);
                  await navigate('/admin/artists', { replace: true });
                  client.removeQueries({ queryKey: ['admin', 'artist', id] });
                  await refresh();
                }}
              />
            </div>
          ) : (
            <div className="mt-1 flex flex-wrap gap-x-6">
              {artist.status === 'published' && (
                <Link
                  to={`/artist/${id}`}
                  className="flex min-h-11 items-center underline underline-offset-4 hover:no-underline"
                >
                  Open on the globe
                </Link>
              )}
              <LinkButton
                onClick={() =>
                  void run(async () =>
                    store(
                      await changeArtist(id, { isHidden: !isHidden }),
                      isHidden ? 'The artist is no longer hidden.' : 'The artist is hidden.',
                    ),
                  )
                }
              >
                {isHidden ? 'Stop hiding' : 'Hide'}
              </LinkButton>
              <LinkButton ref={deletionButton} onClick={() => edit('deletion')}>
                Delete
              </LinkButton>
            </div>
          )}
          <p role="status" className="font-semibold empty:hidden">
            {notice}
          </p>
          <p role="alert" className="empty:hidden">
            {error}
          </p>
        </div>
      </header>

      <section aria-label="Details" className="mb-10">
        <div className="mb-3">
          <SectionTitle>Details</SectionTitle>
        </div>
        <EditRow label="Name" value={name} {...row('name')}>
          <EditForm
            schema={artistNameSchema}
            action="Save"
            onCancel={close}
            onSubmit={change}
            fields={(field) => (
              <TextField label="Name" defaultValue={name} autoFocus {...field('name')} />
            )}
          />
        </EditRow>
        <EditRow
          label="Country"
          value={country ? <CountryName country={country} /> : 'Not decided'}
          {...row('country')}
        >
          <EditForm
            schema={artistCountrySchema}
            action="Save"
            onCancel={close}
            onSubmit={change}
            fields={(field) => (
              <Select
                label="Country"
                empty="Choose a country"
                options={(countries.data?.countries ?? []).map((item) => ({
                  value: item.code,
                  name: item.name,
                }))}
                key={countries.data ? 'ready' : 'loading'}
                defaultValue={country?.code}
                autoFocus
                {...field('countryCode')}
              />
            )}
          />
        </EditRow>
        <EditRow label="City" value={artist.city ?? 'Unknown'} {...row('city')}>
          <EditForm
            schema={artistCitySchema}
            action="Save"
            onCancel={close}
            onSubmit={change}
            fields={(field) => (
              <TextField label="City" defaultValue={artist.city ?? ''} autoFocus {...field('city')} />
            )}
          />
        </EditRow>
        <EditRow
          label="Genres"
          value={artist.genres.map((genre) => sentenceCase(genre.name)).join(', ') || 'None'}
          {...row('genres')}
        >
          <GenrePicker
            genres={artist.genres}
            onSave={(genreIds) => change({ genreIds })}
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
                  {description.url ? (
                    <a
                      href={description.url}
                      target="_blank"
                      rel="noreferrer"
                      className="underline underline-offset-4 hover:no-underline"
                    >
                      {sources[description.source]}
                    </a>
                  ) : (
                    sources[description.source]
                  )}
                </p>
              )}
            </div>
          }
          {...row('description')}
        >
          <EditForm
            schema={artistDescriptionSchema}
            action="Save"
            onCancel={close}
            onSubmit={change}
            fields={(field) => (
              <div>
                <TextArea
                  label="Description"
                  defaultValue={description?.text}
                  autoFocus
                  {...field('description')}
                />
                <p className="mt-1 text-small">
                  Without a text, Sonomad writes a sentence if it knows the city or the year.
                </p>
              </div>
            )}
          />
        </EditRow>
      </section>

      <section aria-label="Tracks">
        <div className="flex flex-wrap items-center justify-between gap-x-6">
          <SectionTitle>Tracks</SectionTitle>
          {open === 'profile' ? (
            <LinkButton onClick={close}>Keep the current profile</LinkButton>
          ) : (
            <LinkButton ref={profileButton} onClick={() => edit('profile')}>
              {profile ? 'Change profile' : 'Choose a profile'}
            </LinkButton>
          )}
        </div>
        {profile && (
          <p className="mb-3">
            {providerNames[profile.provider]}{' '}
            {profile.url ? (
              <a
                href={profile.url}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-4 hover:no-underline"
              >
                profile
              </a>
            ) : (
              'profile'
            )}
            , {methods[profile.method]}
          </p>
        )}
        {open === 'profile' ? (
          <ProfileSearch
            name={name}
            player={player}
            onChoose={(chosen) =>
              void run(async () => {
                player.stop();
                const { provider, externalId } = chosen;
                await store(
                  await changeProfile(id, { provider, externalId }),
                  'The tracks have been replaced.',
                );
              })
            }
          />
        ) : (
          <PreviewTracks
            tracks={tracks}
            player={player}
            onRemove={(track) => {
              const saved = tracks.find((item) => item.externalId === track.externalId);
              if (!saved) return;
              player.stop();
              void run(async () =>
                store(await deleteTrack(id, saved.id), `${track.title} has been removed.`),
              );
            }}
          />
        )}
        <p role="alert" className="empty:hidden">
          {error}
        </p>
      </section>
    </div>
  );
}
