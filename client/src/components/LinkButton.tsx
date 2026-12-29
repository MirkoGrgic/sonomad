import type { ComponentPropsWithRef } from 'react';

/** A less important action that looks like a link. */
export function LinkButton({ className = '', ...props }: ComponentPropsWithRef<'button'>) {
  return (
    <button
      type="button"
      className={`min-h-11 cursor-pointer text-left underline underline-offset-4 hover:no-underline ${className}`}
      {...props}
    />
  );
}
