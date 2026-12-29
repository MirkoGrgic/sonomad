import { type AvatarKey, avatarKeys } from '@sonomad/shared';
import { IconCheck } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { messageOf } from '../../api/request.ts';
import { avatars, avatarUrl } from '../account/avatars.ts';

interface AvatarPickerProps {
  chosen: AvatarKey;
  onChoose: (key: AvatarKey) => Promise<unknown>;
}

/** A picture is saved as soon as it is chosen. */
export function AvatarPicker({ chosen, onChoose }: AvatarPickerProps) {
  const choosing = useMutation({ mutationFn: onChoose });
  return (
    <div className="border-t border-stripe-3 py-4">
      {choosing.isError && (
        <p role="alert" className="mb-3">
          {messageOf(choosing.error)}
        </p>
      )}
      <ul
        aria-label="Pictures"
        className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-4 gap-y-5"
      >
        {avatarKeys.map((key) => {
          const isChosen = key === chosen;
          return (
            <li key={key}>
              <button
                type="button"
                aria-pressed={isChosen}
                onClick={() => choosing.mutate(key)}
                className="group w-full cursor-pointer text-left"
              >
                <img src={avatarUrl(key)} alt="" className="size-20" />
                <span className="mt-2 flex items-center gap-1 font-semibold underline-offset-4 group-hover:underline">
                  {isChosen && <IconCheck size={20} className="shrink-0" aria-hidden />}
                  {avatars[key].name}
                </span>
                <span className="block text-small">{avatars[key].region}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
