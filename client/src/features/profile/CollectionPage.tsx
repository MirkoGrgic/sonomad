import { IconArrowLeft, IconX } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { deleteCollection, getCollection, renameCollection } from '../../api/collections.ts';
import { messageOf } from '../../api/request.ts';
import { Button } from '../../components/Button.tsx';
import { useReturnFocus } from '../../lib/useReturnFocus.ts';
import { NameForm } from '../collections/NameForm.tsx';
import { collectionsKey, useSaving } from '../collections/useCollections.ts';
import { artistCount } from './CollectionCovers.tsx';

interface CollectionPageProps {
  id: number;
  onOpenArtist: (id: number) => void;
  onOpenGlobe: () => void;
}

const linkButton = 'min-h-11 cursor-pointer underline underline-offset-4 hover:no-underline';

export function CollectionPage({ id, onOpenArtist, onOpenGlobe }: CollectionPageProps) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState<'name' | 'deletion' | null>(null);
  const nameButton = useReturnFocus(open === 'name');
  const deletionButton = useReturnFocus(open === 'deletion');
  const { data, error } = useQuery({
    queryKey: [...collectionsKey, id],
    queryFn: ({ signal }) => getCollection(id, signal),
  });
  const saving = useSaving();
  const refresh = () => client.invalidateQueries({ queryKey: collectionsKey });
  const deletion = useMutation({
    mutationFn: () => deleteCollection(id),
    onSuccess: () => {
      client.removeQueries({ queryKey: [...collectionsKey, id] });
      void client.invalidateQueries({ queryKey: collectionsKey, exact: true });
      void navigate('/profile/collections', { replace: true });
    },
  });

  return (
    <>
      <Link
        to="/profile/collections"
        className="mb-3 flex min-h-11 items-center gap-2 self-start underline underline-offset-4 hover:no-underline"
      >
        <IconArrowLeft size={20} aria-hidden />
        Back to collections
      </Link>
      {error && <p role="alert">{messageOf(error)}</p>}
      {data && (
        <>
          <h2 className="font-display text-title leading-none font-extrabold wrap-anywhere">
            {data.name}
          </h2>
          <p className="mt-1">{artistCount(data.artists.length)}</p>
          {!data.isFavourites && open === null && (
            <div className="flex gap-5">
              <button
                ref={nameButton}
                type="button"
                className={linkButton}
                onClick={() => setOpen('name')}
              >
                Rename
              </button>
              <button
                ref={deletionButton}
                type="button"
                className={linkButton}
                onClick={() => setOpen('deletion')}
              >
                Delete collection
              </button>
            </div>
          )}
          {open === 'name' && (
            <NameForm
              action="Save"
              name={data.name}
              className="mt-4 max-w-90"
              onCancel={() => setOpen(null)}
              onSubmit={async (name) => {
                await renameCollection(id, name);
                await refresh();
                setOpen(null);
              }}
            />
          )}
          {open === 'deletion' && (
            <div className="mt-4">
              <p>Delete this collection? Its artists stay in Sonomad. This cannot be undone.</p>
              {deletion.isError && <p role="alert">{messageOf(deletion.error)}</p>}
              <div className="mt-3 flex items-center gap-5">
                <Button
                  face="var(--color-text)"
                  ink="var(--color-bg)"
                  className="min-h-11 px-4 py-2 font-semibold"
                  autoFocus
                  onClick={() => deletion.mutate()}
                >
                  Delete collection
                </Button>
                <button type="button" className={linkButton} onClick={() => setOpen(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {saving.isError && <p role="alert">{messageOf(saving.error)}</p>}
          {data.artists.length === 0 ? (
            <p className="mt-6">
              This collection is empty.{' '}
              <button type="button" className={linkButton} onClick={onOpenGlobe}>
                Find artists on the globe
              </button>
            </p>
          ) : (
            <ul className="mt-6" aria-label="Artists">
              {data.artists.map(({ id: artistId, name, country, pictureUrl }) => (
                <li key={artistId} className="flex items-center gap-2 border-t border-stripe-3">
                  <button
                    type="button"
                    onClick={() => onOpenArtist(artistId)}
                    className="group flex min-w-0 flex-1 cursor-pointer items-center gap-4 py-2 text-left"
                  >
                    <span className="size-14 shrink-0 bg-sea">
                      {pictureUrl && (
                        <img
                          src={pictureUrl}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold wrap-anywhere underline-offset-4 group-hover:underline">
                        {name}
                      </span>
                      <span className="flex items-center gap-2 text-small">
                        <span className={`fi fi-${country.code.toLowerCase()}`} aria-hidden />
                        {country.name}
                      </span>
                    </span>
                  </button>
                  <Button
                    face="var(--color-bg)"
                    ink="var(--color-text)"
                    className="flex size-11 shrink-0 items-center justify-center"
                    aria-label={`Remove ${name}`}
                    onClick={() => saving.mutate({ collectionId: id, artistId, isSaved: false })}
                  >
                    <IconX size={20} aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
