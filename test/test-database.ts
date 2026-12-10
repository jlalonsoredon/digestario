// Real, migrated SQLite database in memory for repository tests (node:sqlite, no encryption).
import { prepareDatabase } from '../src/storage/migrations';
import { createSqlDriver, type SqlDriver } from '../src/storage/sql-driver';
import { openNodeSqlite } from './node-sqlite-driver';

export async function openTestDatabase(): Promise<SqlDriver> {
  const db = createSqlDriver(openNodeSqlite());
  await prepareDatabase(db);
  return db;
}

/** Predictable ids: id-1, id-2, … */
export function sequentialIds(prefix = 'id'): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `${prefix}-${next}`;
  };
}
