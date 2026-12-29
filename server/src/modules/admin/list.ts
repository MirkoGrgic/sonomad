import type { Queryable } from '../../db/pool.ts';

export const PAGE_SIZE = 50;

export interface Page<T> {
  rows: T[];
  total: number;
  pageCount: number;
}

interface PageQuery {
  /** The table with its alias, for example `genres g`. */
  table: string;
  where: string;
  order: string;
  select: string;
}

/** Chooses the rows of the page first, so that the other data is read only for them. */
export async function findPage<T extends object>(
  db: Queryable,
  { table, where, order, select }: PageQuery,
  parameters: unknown[],
  page: number,
): Promise<Page<T>> {
  const next = parameters.length + 1;
  const alias = table.split(' ')[1];
  const [{ rows: counts }, { rows }] = await Promise.all([
    db.query<{ total: number }>(`select count(*) as total from ${table} where ${where}`, parameters),
    db.query<T>(
      `with page as materialized (
         select ${alias}.id from ${table} where ${where}
         order by ${order} limit $${next} offset $${next + 1})
       select ${select} from ${table} where ${alias}.id in (select id from page)
       order by ${order}`,
      [...parameters, PAGE_SIZE, (page - 1) * PAGE_SIZE],
    ),
  ]);
  const { total } = counts[0]!;
  return { rows, total, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** A pattern that finds the text anywhere. Its own special characters lose their meaning. */
export const containing = (text: string): string => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
