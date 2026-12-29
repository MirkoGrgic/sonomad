import pg from 'pg';

const INT8_OID = 20;

// Identifiers and counts stay far below Number.MAX_SAFE_INTEGER.
const types: pg.CustomTypesConfig = {
  getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
    oid === INT8_OID && format !== 'binary'
      ? Number
      : (pg.types.getTypeParser(oid, format) as unknown)) as typeof pg.types.getTypeParser,
};

export type Pool = pg.Pool;
/** Anything that can run a query: the pool, or one client inside a transaction. */
export type Queryable = Pick<pg.ClientBase, 'query'>;

export function createPool(connectionString: string): Pool {
  return new pg.Pool({ connectionString, types });
}
