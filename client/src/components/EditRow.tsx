import type { ReactNode } from 'react';
import { useReturnFocus } from '../lib/useReturnFocus.ts';

interface EditRowProps {
  label: string;
  value: ReactNode;
  isEditing: boolean;
  onEdit: () => void;
  /** The form that takes the place of the value. */
  children: ReactNode;
}

export function EditRow({ label, value, isEditing, onEdit, children }: EditRowProps) {
  const button = useReturnFocus(isEditing);

  if (isEditing) return <div className="border-t border-stripe-3 py-3">{children}</div>;
  return (
    <div className="flex min-h-11 items-start gap-4 border-t border-stripe-3 py-1">
      <span className="w-30 shrink-0 py-2.5">{label}</span>
      <div className="min-w-0 flex-1 py-2.5 font-semibold wrap-anywhere">{value}</div>
      <button
        ref={button}
        type="button"
        aria-label={`Edit ${label.toLowerCase()}`}
        onClick={onEdit}
        className="min-h-11 cursor-pointer underline underline-offset-4 hover:no-underline"
      >
        Edit
      </button>
    </div>
  );
}
