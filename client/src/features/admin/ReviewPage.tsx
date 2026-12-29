import { type AdminArtist, artistCountrySchema, type ReviewKind, reviewKinds } from '@sonomad/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Link, Navigate, NavLink, useParams } from 'react-router';
import {
  changeArtist,
  changeProfile,
  getReviewCounts,
  getReviewItem,
  resolveOrigin,
} from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';
import { Button } from '../../components/Button.tsx';
import { LinkButton } from '../../components/LinkButton.tsx';
import { Select } from '../../components/Select.tsx';
import { sentenceCase } from '../../lib/text.ts';
import { useForm } from '../../lib/useForm.ts';
import { useAdminPlayer, useSidebarColor } from './AdminApp.tsx';
import { useAction, useCountries } from './adminQueries.ts';
import { CountryName, PageTitle } from './PageTitle.tsx';
import { ProfileSearch } from './ProfileSearch.tsx';

const kinds: Record<ReviewKind, { name: string; explanation: string }> = {
  former: {
    name: 'Former countries',
    explanation:
      'These artists come from a country that no longer exists, and the sources do not agree on the city. They stay hidden until you choose a country.',
  },
  differs: {
    name: 'Sources differ',
    explanation:
      'Wikidata names another country for these artists. They keep the country from MusicBrainz until you decide.',
  },
  audio: {
    name: 'Unclear audio',
    explanation:
      'Several profiles or artists have the same name. Listen to the tracks and choose the right profile.',
  },
};

export function ReviewPage() {
  const { kind: name } = useParams();
  const kind = reviewKinds.find((item) => item === name);
  const counts = useQuery({
    queryKey: ['admin', 'review', 'counts'],
    queryFn: ({ signal }) => getReviewCounts(signal),
  });
  if (!kind) return <Navigate to="/admin/review" replace />;
  return (
    <div className="max-w-230">
      <PageTitle>Review</PageTitle>
      <nav aria-label="Kinds of review" className="mb-4 flex flex-wrap gap-x-7">
        {reviewKinds.map((item) => (
          <NavLink
            key={item}
            to={`/admin/review/${item}`}
            className={({ isActive }) =>
              `flex min-h-11 items-center border-b-2 ${isActive ? 'border-text font-semibold' : 'border-transparent underline-offset-4 hover:underline'}`
            }
          >
            {kinds[item].name}
            {counts.data && ` (${counts.data[item].toLocaleString('en')})`}
          </NavLink>
        ))}
      </nav>
      <p className="mb-7 max-w-170">{kinds[kind].explanation}</p>
      <Queue key={kind} kind={kind} />
    </div>
  );
}

/** One artist at a time. A decision or "Skip" brings the next one. */
function Queue({ kind }: { kind: ReviewKind }) {
  const client = useQueryClient();
  const { run, error: actionError } = useAction();
  const [skipped, setSkipped] = useState<number[]>([]);
  const [notice, setNotice] = useState<ReactNode>('');
  const queryKey = ['admin', 'review', kind, skipped];
  const { data, error } = useQuery({
    queryKey,
    queryFn: ({ signal }) => getReviewItem(kind, skipped, signal),
    placeholderData: keepPreviousData,
    // The artist on the screen must not change while the administrator thinks.
    refetchOnWindowFocus: false,
  });
  const artist = data?.artist;
  useSidebarColor(artist?.country?.region.color);

  const decide = (work: () => Promise<AdminArtist>, describe: (artist: AdminArtist) => string) =>
    run(async () => {
      const changed = await work();
      client.setQueryData(['admin', 'artist', changed.id], changed);
      setNotice(
        <>
          {describe(changed)}{' '}
          <Link
            to={`/admin/artists/${changed.id}`}
            className="font-normal underline underline-offset-4 hover:no-underline"
          >
            Open {changed.name}
          </Link>
        </>,
      );
    });

  const actions = artist && (
    <div className="flex gap-6">
      <LinkButton
        onClick={() =>
          void decide(
            () => changeArtist(artist.id, { isHidden: true }),
            ({ name }) => `${name} is hidden.`,
          )
        }
      >
        Hide artist
      </LinkButton>
      <LinkButton
        onClick={() => {
          setNotice('');
          setSkipped([...skipped, artist.id]);
        }}
      >
        Skip
      </LinkButton>
    </div>
  );

  return (
    <>
      {notice && (
        <p role="status" className="mb-6 font-semibold">
          {notice}
        </p>
      )}
      {(error || actionError) && <p role="alert">{actionError || messageOf(error)}</p>}
      {data && !artist && (
        <p>
          {skipped.length === 0 ? (
            'No artist waits here.'
          ) : (
            <>
              Only the artists that you skipped are left.{' '}
              <LinkButton onClick={() => setSkipped([])}>Show them again</LinkButton>
            </>
          )}
        </p>
      )}
      {artist && (
        <article key={artist.id} aria-label={artist.name}>
          <h3 className="font-display text-title leading-none font-extrabold wrap-anywhere text-(--region)">
            <Link to={`/admin/artists/${artist.id}`} className="underline-offset-8 hover:underline">
              {artist.name}
            </Link>
          </h3>
          <p className="mt-2 mb-5">
            {[
              { solo: 'Solo artist', band: 'Band', none: 'Artist' }[artist.type ?? 'none'],
              ...artist.genres.map((genre) => sentenceCase(genre.name)),
            ].join(', ')}
          </p>
          {kind === 'audio' ? (
            <AudioDecision
              artist={artist}
              actions={actions}
              onChoose={(profile) =>
                decide(
                  () => changeProfile(artist.id, profile),
                  ({ name, status }) =>
                    status === 'published'
                      ? `${name} is published.`
                      : `The profile of ${name} has no tracks with a preview.`,
                )
              }
            />
          ) : (
            <OriginDecision
              artist={artist}
              actions={actions}
              onConfirm={(countryCode) =>
                decide(
                  () => resolveOrigin(artist.id, countryCode),
                  ({ name, country, tracks }) =>
                    `${name} belongs to ${country?.name}.${tracks.length ? '' : ' The next import looks for the tracks.'}`,
                )
              }
            />
          )}
        </article>
      )}
    </>
  );
}

const sourceNames = { musicbrainz: 'MusicBrainz', wikidata: 'Wikidata' };

function OriginDecision(props: {
  artist: AdminArtist;
  actions: ReactNode;
  onConfirm: (countryCode: string) => Promise<unknown>;
}) {
  const { artist, actions, onConfirm } = props;
  const countries = useCountries();
  const form = useForm(artistCountrySchema, ({ countryCode }) => onConfirm(countryCode));
  const opinions = (['musicbrainz', 'wikidata'] as const).map((source) => {
    const evidence = artist.evidence.find((item) => item.source === source);
    // The country of an artist comes from MusicBrainz until someone decides.
    const country = (source === 'musicbrainz' && artist.country) || evidence?.country;
    return { source, city: evidence?.city, country };
  });
  const suggestion = opinions.find((opinion) => opinion.country)?.country?.code;

  return (
    <>
      <div className="mb-5 grid max-w-170 grid-cols-2 gap-4">
        {opinions.map(({ source, city, country }) => (
          <section key={source} className="border border-stripe-3 px-4 py-3">
            <h4 className="font-semibold">{sourceNames[source]}</h4>
            <p>{country ? <CountryName country={country} /> : 'Country unknown'}</p>
            <p>{city ?? 'City unknown'}</p>
          </section>
        ))}
      </div>
      <form noValidate onSubmit={(event) => void form.onSubmit(event)}>
        <Select
          key={countries.data ? 'ready' : 'loading'}
          className="max-w-90"
          label="Country"
          empty="Choose a country"
          options={(countries.data?.countries ?? []).map(({ code, name }) => ({
            value: code,
            name,
          }))}
          defaultValue={suggestion}
          {...form.field('countryCode')}
        />
        <Button
          type="submit"
          face="var(--color-text)"
          ink="var(--color-bg)"
          className="mt-4 min-h-11 px-4 py-2 font-semibold"
          aria-disabled={form.isPending}
        >
          Confirm country
        </Button>
      </form>
      <div className="mt-2">{actions}</div>
    </>
  );
}

function AudioDecision(props: {
  artist: AdminArtist;
  actions: ReactNode;
  onChoose: (profile: { provider: 'deezer' | 'itunes'; externalId: string }) => Promise<unknown>;
}) {
  const { artist, actions, onChoose } = props;
  const player = useAdminPlayer();
  return (
    <>
      {artist.country && (
        <p>
          <CountryName country={artist.country} />
          {artist.city && `, ${artist.city}`}
        </p>
      )}
      {/* Above the profiles, because there can be many. */}
      <div className="mb-3">{actions}</div>
      <ProfileSearch
        name={artist.name}
        player={player}
        onChoose={({ provider, externalId }) => {
          player.stop();
          void onChoose({ provider, externalId });
        }}
      />
    </>
  );
}
