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

/**
 * Wraps one connection in a FIFO queue (research R3). A transaction holds the queue from
 * BEGIN IMMEDIATE to COMMIT/ROLLBACK, so no other operation can run inside it. Inside the
 * body use only `tx`: calling the driver itself there would wait for the transaction forever.
 */
export function createSqlDriver(raw: RawSqlConnection): SqlDriver {
  let tail: Promise<unknown> = Promise.resolve();

  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = tail.then(operation);
    tail = result.catch(() => undefined);
    return result;
  }

  const direct: SqlExecutor = {
    exec: (sql) => raw.exec(sql),
    run: (sql, params) => raw.run(sql, params),
    all: (sql, params) => raw.all(sql, params),
    get: (sql, params) => raw.get(sql, params),
  };

  return {
    exec: (sql) => enqueue(() => raw.exec(sql)),
    run: (sql, params) => enqueue(() => raw.run(sql, params)),
    all: (sql, params) => enqueue(() => raw.all(sql, params)),
    get: (sql, params) => enqueue(() => raw.get(sql, params)),
    transaction: (work) =>
      enqueue(async () => {
        await raw.exec('BEGIN IMMEDIATE');
        try {
          const result = await work(direct);
          await raw.exec('COMMIT');
          return result;
        } catch (error) {
          await raw.exec('ROLLBACK');
          throw error;
        }
      }),
    close: () => enqueue(() => raw.close()),
  };
}
