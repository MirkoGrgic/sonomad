import type { Collection } from '@sonomad/shared';
import { IconPlus, IconSquare, IconSquareCheckFilled, IconX } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { createCollection } from '../../api/collections.ts';
import { Button } from '../../components/Button.tsx';
import { useReturnFocus } from '../../lib/useReturnFocus.ts';
import { NameForm } from './NameForm.tsx';
import { collectionsKey } from './useCollections.ts';

interface CollectionMenuProps {
  artistId: number;
  collections: Collection[];
  /** True while the menu goes back into its icon. */
  isClosing: boolean;
  onSave: (collectionId: number, isSaved: boolean) => void;
  onClose: () => void;
}

export function CollectionMenu(props: CollectionMenuProps) {
  const { artistId, collections, isClosing, onSave, onClose } = props;
  const [isNaming, setIsNaming] = useState(false);
  const newButton = useReturnFocus(isNaming);
  const client = useQueryClient();
  const row =
    'flex min-h-11 w-full cursor-pointer items-center gap-2 py-1 text-left underline-offset-4 -outline-offset-2! hover:underline';

  return (
    <section
      aria-label="Collections"
      inert={isClosing}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        if (isNaming) setIsNaming(false);
        else onClose();
      }}
      className={`collection-menu absolute inset-x-0 top-full z-10 border-2 border-text bg-bg px-3 pb-1 text-text ${isClosing ? 'is-closed' : ''}`}
    >
      <div className="flex items-center justify-between py-1">
        <h3 className="font-semibold">Collections</h3>
        <Button
          face="var(--color-bg)"
          ink="var(--color-text)"
          className="-mr-2 flex size-11 items-center justify-center"
          aria-label="Close collections"
          autoFocus
          onClick={onClose}
        >
          <IconX aria-hidden />
        </Button>
      </div>
      <ul className="max-h-60 overflow-y-auto [scrollbar-color:var(--color-text)_transparent] [scrollbar-width:thin]">
        {collections.map(({ id, name, artistIds }) => {
          const isSaved = artistIds.includes(artistId);
          const Icon = isSaved ? IconSquareCheckFilled : IconSquare;
          return (
            <li key={id} className="border-t border-stripe-3">
              <button
                type="button"
                role="checkbox"
                aria-checked={isSaved}
                onClick={() => onSave(id, !isSaved)}
                className={row}
              >
                <Icon size={20} className="shrink-0" aria-hidden />
                <span className="min-w-0 wrap-anywhere">{name}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-stripe-3">
        {isNaming ? (
          <NameForm
            action="Create"
            className="py-2"
            onCancel={() => setIsNaming(false)}
            onSubmit={async (name) => {
              const id = await createCollection(name);
              await client.invalidateQueries({ queryKey: collectionsKey, exact: true });
              onSave(id, true);
              setIsNaming(false);
            }}
          />
        ) : (
          <button
            ref={newButton}
            type="button"
            onClick={() => setIsNaming(true)}
            className={`${row} font-semibold`}
          >
            <IconPlus size={20} className="shrink-0" aria-hidden />
            New collection
          </button>
        )}
      </div>
    </section>
  );
}
