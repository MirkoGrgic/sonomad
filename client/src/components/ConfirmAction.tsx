import { useState } from 'react';
import { messageOf } from '../api/request.ts';
import { Button } from './Button.tsx';
import { LinkButton } from './LinkButton.tsx';

interface ConfirmActionProps {
  question: string;
  action: string;
  onConfirm: () => Promise<unknown>;
  onCancel: () => void;
}

/** Asks before an important change, in the same place, without a dialog. */
export function ConfirmAction({ question, action, onConfirm, onCancel }: ConfirmActionProps) {
  const [error, setError] = useState('');
  const [isPending, setIsPending] = useState(false);
  const confirm = async () => {
    if (isPending) return;
    setIsPending(true);
    setError('');
    try {
      await onConfirm();
    } catch (failure) {
      setError(messageOf(failure));
      setIsPending(false);
    }
  };
  return (
    <div
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
    >
      <p>{question}</p>
      <p role="alert" className="mt-1 empty:hidden">
        {error}
      </p>
      <div className="mt-3 flex items-center gap-5">
        <Button
          face="var(--color-text)"
          ink="var(--color-bg)"
          className="min-h-11 px-4 py-2 font-semibold"
          autoFocus
          aria-disabled={isPending}
          onClick={() => void confirm()}
        >
          {action}
        </Button>
        <LinkButton onClick={onCancel}>Cancel</LinkButton>
      </div>
    </div>
  );
}
