import type { AudioProfile } from '@sonomad/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { getProfileTracks, searchProfiles } from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';
import { Button } from '../../components/Button.tsx';
import { LinkButton } from '../../components/LinkButton.tsx';
import type { Player } from '../player/createPlayer.ts';
import { RowPicture } from './DataTable.tsx';
import { PreviewTracks } from './PreviewTracks.tsx';
import { SearchField } from './SearchField.tsx';

export const providerNames = { deezer: 'Deezer', itunes: 'iTunes' };

interface ProfileSearchProps {
  /** Searched at once. */
  name: string;
  player: Player;
  onChoose: (profile: AudioProfile) => void;
}

/** Finds a profile at the audio providers. Its tracks can be heard before it is chosen. */
export function ProfileSearch({ name, player, onChoose }: ProfileSearchProps) {
  const [search, setSearch] = useState(name);
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, isFetching } = useQuery({
    queryKey: ['admin', 'profiles', search],
    queryFn: ({ signal }) => searchProfiles(search, signal),
    enabled: search !== '',
    // Every search counts in the limits of the providers.
    staleTime: Infinity,
  });
  const failed = data?.failed.map((provider) => providerNames[provider]).join(' and ');

  return (
    <div>
      <SearchField
        label="Search Deezer and iTunes"
        value={search}
        onChange={(text) => {
          setSearch(text);
          setOpen(null);
        }}
        className="mb-3 max-w-105"
      />
      <p role="status" className="empty:hidden">
        {isFetching && 'Searching.'}
        {!isFetching && failed && `${failed} did not answer. The other profiles are below.`}
        {!isFetching && data?.profiles.length === 0 && 'No profile has this name.'}
      </p>
      {error && !isFetching && <p role="alert">{messageOf(error)}</p>}
      <ul aria-label="Profiles">
        {data?.profiles.map((profile) => {
          const key = `${profile.provider}:${profile.externalId}`;
          const isOpen = open === key;
          return (
            <li key={key} className="border-t border-stripe-3">
              <div className="flex min-h-16 items-center gap-4 py-2">
                <RowPicture url={profile.pictureUrl} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold wrap-anywhere">{profile.name}</p>
                  <p className="text-small">
                    {profile.url ? (
                      <a
                        href={profile.url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline underline-offset-4 hover:no-underline"
                      >
                        {providerNames[profile.provider]}
                      </a>
                    ) : (
                      providerNames[profile.provider]
                    )}
                    {profile.usedBy && (
                      <>
                        , used by{' '}
                        <Link
                          to={`/admin/artists/${profile.usedBy.id}`}
                          className="underline underline-offset-4 hover:no-underline"
                        >
                          {profile.usedBy.name}
                        </Link>
                      </>
                    )}
                  </p>
                </div>
                <LinkButton
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? 'Close' : 'Show'} tracks of ${profile.name}`}
                  onClick={() => {
                    player.stop();
                    setOpen(isOpen ? null : key);
                  }}
                >
                  {isOpen ? 'Close tracks' : 'Show tracks'}
                </LinkButton>
                {!profile.usedBy && (
                  <Button
                    face="var(--color-text)"
                    ink="var(--color-bg)"
                    className="min-h-11 px-4 py-2 font-semibold"
                    aria-label={`Choose ${profile.name}`}
                    onClick={() => onChoose(profile)}
                  >
                    Choose
                  </Button>
                )}
              </div>
              {isOpen && <ProfileTracks profile={profile} player={player} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ProfileTracks({ profile, player }: { profile: AudioProfile; player: Player }) {
  const { provider, externalId } = profile;
  const { data, error } = useQuery({
    queryKey: ['admin', 'profileTracks', provider, externalId],
    queryFn: ({ signal }) => getProfileTracks({ provider, externalId }, signal),
    staleTime: Infinity,
  });
  return (
    <div className="pb-4 pl-16">
      {error && <p role="alert">{messageOf(error)}</p>}
      {!data && !error && <p role="status">Loading the tracks.</p>}
      {data && <PreviewTracks tracks={data.tracks} player={player} />}
    </div>
  );
}
