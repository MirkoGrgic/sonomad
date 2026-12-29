import type { FilterName } from '@sonomad/shared';
import { IconX } from '@tabler/icons-react';
import { Button } from '../../components/Button.tsx';
import { type ActiveFilters, filterLabels, filterNames, optionLabel } from './activeFilters.ts';

interface FilterTagsProps {
  active: ActiveFilters;
  onRemove: (name: FilterName) => void;
}

/** The active filters while the menu is closed. */
export function FilterTags({ active, onRemove }: FilterTagsProps) {
  const names = filterNames.filter((name) => active[name]);
  if (names.length === 0) return null;
  return (
    <ul aria-label="Active filters" className="flex max-w-80 flex-wrap justify-end gap-3">
      {names.map((name) => {
        const label = optionLabel(active[name]!.name);
        return (
          <li
            key={name}
            className="flex min-w-0 items-center border border-text bg-bg pl-2 text-small"
          >
            <span className="min-w-0 wrap-anywhere">{label}</span>
            <Button
              face="var(--color-bg)"
              ink="var(--color-text)"
              // The area that reacts to touch is larger than the button.
              className="flex size-8 shrink-0 items-center justify-center overflow-visible! after:absolute after:-inset-2"
              aria-label={`Remove ${filterLabels[name].toLowerCase()}: ${label}`}
              onClick={() => onRemove(name)}
            >
              <IconX size={16} aria-hidden />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
