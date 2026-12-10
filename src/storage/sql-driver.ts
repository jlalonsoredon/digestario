export type SqlValue = string | number | null;

export type SqlRow = Record<string, SqlValue>;

/** Minimal connection that each platform implements (expo-sqlite in the app, node:sqlite in tests). */
export interface RawSqlConnection {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<void>;
  all<T extends SqlRow>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  get<T extends SqlRow>(sql: string, params?: readonly SqlValue[]): Promise<T | null>;
  close(): Promise<void>;
}

/** Connection used by repositories: operations run in order and transactions are exclusive. */
export interface SqlDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<void>;
  all<T extends SqlRow>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  get<T extends SqlRow>(sql: string, params?: readonly SqlValue[]): Promise<T | null>;
  transaction<T>(work: (tx: SqlExecutor) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** What a transaction body can use: the same queries, without nesting transactions. */
export type SqlExecutor = Pick<SqlDriver, 'exec' | 'run' | 'all' | 'get'>;
