import { IconArrowLeft, IconPlus } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

export function PageTitle({ children, add }: { children: string; add?: [string, string] }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-7">
      <h2 className="font-display text-title leading-none font-extrabold">{children}</h2>
      {add && (
        <Link
          to={add[0]}
          className="flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline"
        >
          <IconPlus size={20} aria-hidden />
          {add[1]}
        </Link>
      )}
    </div>
  );
}

/** Returns to the list with the same filters and page, if the visitor came from it. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  const state: unknown = useLocation().state;
  const from = state && typeof state === 'object' && 'from' in state ? String(state.from) : '';
  return (
    <Link
      to={to + from}
      className="mb-4 inline-flex min-h-11 items-center gap-2 underline underline-offset-4 hover:no-underline"
    >
      <IconArrowLeft size={20} aria-hidden />
      {children}
    </Link>
  );
}

export const SectionTitle = ({ children }: { children: ReactNode }) => (
  <h3 className="font-display text-large leading-none font-extrabold">{children}</h3>
);

export function CountryName({ country }: { country: { code: string; name: string } }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`fi fi-${country.code.toLowerCase()} shrink-0`} aria-hidden />
      {country.name}
    </span>
  );
}
