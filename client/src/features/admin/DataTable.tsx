import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

interface Column<T> {
  name: string;
  /** For example `w-1/3`. */
  width?: string;
  cell: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  label: string;
  rows: T[];
  keyOf: (row: T) => string | number;
  /** A picture or a colour before the first column. */
  picture?: (row: T) => ReactNode;
  columns: Column<T>[];
}

export function DataTable<T>({ label, rows, keyOf, picture, columns }: DataTableProps<T>) {
  if (rows.length === 0) return <p className="py-4">Nothing matches.</p>;
  return (
    <table aria-label={label} className="w-full table-fixed text-left">
      <thead>
        <tr className="h-10 text-small">
          {picture && (
            <th className="w-17">
              <span className="sr-only">Picture</span>
            </th>
          )}
          {columns.map(({ name, width = '' }) => (
            <th key={name} className={`pr-4 font-semibold ${width}`}>
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={keyOf(row)} className="relative h-16 border-t border-stripe-3">
            {picture && <td>{picture(row)}</td>}
            {columns.map(({ name, cell }) => (
              <td key={name} className="py-2 pr-4 wrap-anywhere">
                {cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The name of a row. The whole row opens its page. */
export function RowLink({ to, children }: { to: string; children: ReactNode }) {
  const { search } = useLocation();
  return (
    <Link
      to={to}
      state={{ from: search }}
      className="font-semibold underline-offset-4 after:absolute after:inset-0 hover:underline"
    >
      {children}
    </Link>
  );
}

export function RowPicture({ url }: { url: string | null }) {
  return (
    <span className="block size-12 bg-sea">
      {url && <img src={url} alt="" loading="lazy" className="size-full object-cover" />}
    </span>
  );
}

interface PagesProps {
  page: number;
  pageCount: number;
  total: number;
  onChange: (page: string) => void;
}

export function Pages({ page, pageCount, total, onChange }: PagesProps) {
  const button = 'min-h-11 cursor-pointer font-semibold underline underline-offset-4 hover:no-underline';
  if (total === 0) return null;
  return (
    <div className="flex min-h-13 items-center gap-6 border-t border-stripe-3">
      <p className="mr-auto tabular-nums">
        Page {page.toLocaleString('en')} of {pageCount.toLocaleString('en')}, {total.toLocaleString('en')}{' '}
        in total
      </p>
      {page > 1 && (
        <button type="button" className={button} onClick={() => onChange(String(page - 1))}>
          Previous
        </button>
      )}
      {page < pageCount && (
        <button type="button" className={button} onClick={() => onChange(String(page + 1))}>
          Next
        </button>
      )}
    </div>
  );
}
