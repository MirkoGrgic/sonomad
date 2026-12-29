import type { ReactNode } from 'react';

interface FieldProps {
  id: string;
  label: string;
  error?: string | undefined;
  className?: string;
  children: ReactNode;
}

/** A form control with its label and message. */
export function Field({ id, label, error, className = '', children }: FieldProps) {
  return (
    <div data-field className={className}>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1">
          {error}
        </p>
      )}
    </div>
  );
}

export const describeError = (id: string, error: string | undefined) => ({
  'aria-invalid': error !== undefined,
  'aria-describedby': error ? `${id}-error` : undefined,
});
