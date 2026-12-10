/// <reference types="node" />
// Test-only RawSqlConnection over Node's built-in SQLite (no SQLCipher: encryption is
// verified on the device). Lets repository and migration tests run real SQL.
import { DatabaseSync } from 'node:sqlite';

import type { RawSqlConnection, SqlRow, SqlValue } from '../src/storage/sql-driver';

function plain<T extends SqlRow>(row: unknown): T {
  return { ...(row as T) };
}

export function openNodeSqlite(path = ':memory:'): RawSqlConnection {
  const db = new DatabaseSync(path);
  return {
    async exec(sql) {
      db.exec(sql);
    },
    async run(sql, params: readonly SqlValue[] = []) {
      db.prepare(sql).run(...params);
    },
    async all<T extends SqlRow>(sql: string, params: readonly SqlValue[] = []) {
      return db
        .prepare(sql)
        .all(...params)
        .map((row) => plain<T>(row));
    },
    async get<T extends SqlRow>(sql: string, params: readonly SqlValue[] = []) {
      const row = db.prepare(sql).get(...params);
      return row === undefined ? null : plain<T>(row);
    },
    async close() {
      db.close();
    },
  };
}
