import type { Collection } from '@sonomad/shared';
import { IconHeart, IconPlus } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { createCollection } from '../../api/collections.ts';
import { useReturnFocus } from '../../lib/useReturnFocus.ts';
import { NameForm } from '../collections/NameForm.tsx';
import { collectionsKey, useCollections } from '../collections/useCollections.ts';

export function CollectionCovers() {
  const { data, isError } = useCollections(true);
  const client = useQueryClient();
  const [isNaming, setIsNaming] = useState(false);
  const newButton = useReturnFocus(isNaming);
  return (
    <section aria-label="Collections">
      <div className="mb-3 flex">
        {!isNaming && (
          <button
            ref={newButton}
            type="button"
            onClick={() => setIsNaming(true)}
            className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold underline-offset-4 hover:underline"
          >
            <IconPlus size={20} aria-hidden />
            New collection
          </button>
        )}
      </div>
      {isNaming && (
        <NameForm
          action="Create"
          className="mb-5 max-w-90"
          onCancel={() => setIsNaming(false)}
          onSubmit={async (name) => {
            await createCollection(name);
            await client.invalidateQueries({ queryKey: collectionsKey });
            setIsNaming(false);
          }}
        />
      )}
      {isError && <p role="alert">The collections could not be loaded.</p>}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-5">
        {data?.collections.map((collection) => (
          <li key={collection.id} className="min-w-0">
            <Link to={`/profile/collections/${collection.id}`} className="group block">
              <Cover collection={collection} />
              <span className="mt-2 block font-semibold wrap-anywhere underline-offset-4 group-hover:underline">
                {collection.name}
              </span>
              <span className="block text-small">{artistCount(collection.artistIds.length)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export const artistCount = (count: number) => (count === 1 ? '1 artist' : `${count} artists`);

/** Up to four pictures of artists fill the square. An empty one stays plain. */
function Cover({ collection: { covers, isFavourites } }: { collection: Collection }) {
  return (
    <span
      className={`grid aspect-square w-full bg-sea ${covers.length > 1 ? 'grid-cols-2' : ''} ${covers.length > 2 ? 'grid-rows-2' : ''}`}
    >
      {covers.map((url, index) => (
        <img
          key={url}
          src={url}
          alt=""
          loading="lazy"
          className={`size-full min-h-0 min-w-0 object-cover ${covers.length === 3 && index === 0 ? 'row-span-2' : ''}`}
          onError={(event) => {
            event.currentTarget.style.visibility = 'hidden';
          }}
        />
      ))}
      {covers.length === 0 && isFavourites && (
        <IconHeart className="place-self-center" size={40} aria-hidden />
      )}
    </span>
  );
}
