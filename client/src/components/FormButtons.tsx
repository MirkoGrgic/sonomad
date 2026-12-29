import { Button } from './Button.tsx';

interface FormButtonsProps {
  action: string;
  isPending: boolean;
  onCancel: () => void;
}

/** The end of a form that opens in place, on the dark background. */
export function FormButtons({ action, isPending, onCancel }: FormButtonsProps) {
  return (
    <div className="mt-3 flex items-center gap-5">
      <Button
        type="submit"
        face="var(--color-text)"
        ink="var(--color-bg)"
        className="min-h-11 px-4 py-2 font-semibold"
        aria-disabled={isPending}
      >
        {action}
      </Button>
      <button
        type="button"
        onClick={onCancel}
        className="min-h-11 cursor-pointer underline underline-offset-4 hover:no-underline"
      >
        Cancel
      </button>
    </div>
  );
}
