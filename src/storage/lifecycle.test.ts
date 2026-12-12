import { createMemoryKeyStore } from '../../test/memory-key-store';
import { openNodeSqlite } from '../../test/node-sqlite-driver';
import { DATABASE_KEY_NAME } from './key-store';
import { createDatabaseLifecycle } from './lifecycle';
import { MIGRATIONS } from './migrations';
import type { RawSqlConnection } from './sql-driver';
import { StorageError } from './storage-error';

interface FakeConnection {
  open: () => Promise<RawSqlConnection>;
  statements: string[];
  opened: number;
  closed: number;
}

/**
 * Real SQLite (node:sqlite) that records every statement. node:sqlite has no SQLCipher, so
 * `withCipher` makes it answer PRAGMA cipher_version the way an encrypted build does.
 */
function fakeConnection({ withCipher }: { withCipher: boolean }): FakeConnection {
  const fake: FakeConnection = {
    statements: [],
    opened: 0,
    closed: 0,
    async open() {
      fake.opened += 1;
      const raw = openNodeSqlite();
      const log = (sql: string) => fake.statements.push(sql.trim());
      return {
        exec: async (sql) => {
          log(sql);
          return raw.exec(sql);
        },
        run: async (sql, params) => {
          log(sql);
          return raw.run(sql, params);
        },
        all: async (sql, params) => {
          log(sql);
          return raw.all(sql, params);
        },
        get: async <T extends Record<string, string | number | null>>(
          sql: string,
          params?: readonly (string | number | null)[],
        ) => {
          log(sql);
          if (withCipher && /^PRAGMA cipher_version/i.test(sql.trim())) {
            return { cipher_version: '4.6.1 community' } as unknown as T;
          }
          return raw.get<T>(sql, params);
        },
        close: async () => {
          fake.closed += 1;
          return raw.close();
        },
      };
    },
  };
  return fake;
}

function fixedRandom() {
  const calls: number[] = [];
  return {
    calls,
    randomBytes: async (count: number) => {
      calls.push(count);
      return Uint8Array.from({ length: count }, (_, i) => i);
    },
  };
}

/** No database file yet: a first install. */
const noDatabaseFile = {
  databaseExists: async () => false,
  deleteDatabase: async () => {},
};

const EXPECTED_HEX = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join('');

describe('DatabaseLifecycle.open', () => {
  it('creates a 256-bit key on first use and stores it in the secure store', async () => {
    const keyStore = createMemoryKeyStore();
    const random = fixedRandom();
    const connection = fakeConnection({ withCipher: true });

    await createDatabaseLifecycle({
      keyStore,
      randomBytes: random.randomBytes,
      openConnection: connection.open,
      ...noDatabaseFile,
    }).open();

    expect(random.calls).toEqual([32]);
    expect(keyStore.entries.get(DATABASE_KEY_NAME)).toBe(EXPECTED_HEX);
  });

  it('applies the key before any other statement', async () => {
    const connection = fakeConnection({ withCipher: true });
    await createDatabaseLifecycle({
      keyStore: createMemoryKeyStore(),
      randomBytes: fixedRandom().randomBytes,
      openConnection: connection.open,
      ...noDatabaseFile,
    }).open();

    expect(connection.statements[0]).toBe(`PRAGMA key = "x'${EXPECTED_HEX}'"`);
    expect(connection.statements[1]).toMatch(/^PRAGMA cipher_version/i);
  });

  it('reuses the stored key on later openings', async () => {
    const stored = 'ab'.repeat(32);
    const keyStore = createMemoryKeyStore({ [DATABASE_KEY_NAME]: stored });
    const random = fixedRandom();
    const connection = fakeConnection({ withCipher: true });

    await createDatabaseLifecycle({
      keyStore,
      randomBytes: random.randomBytes,
      openConnection: connection.open,
      ...noDatabaseFile,
    }).open();

    expect(random.calls).toEqual([]);
    expect(keyStore.entries.get(DATABASE_KEY_NAME)).toBe(stored);
    expect(connection.statements[0]).toBe(`PRAGMA key = "x'${stored}'"`);
  });

  it('returns a migrated database', async () => {
    const db = await createDatabaseLifecycle({
      keyStore: createMemoryKeyStore(),
      randomBytes: fixedRandom().randomBytes,
      openConnection: fakeConnection({ withCipher: true }).open,
      ...noDatabaseFile,
    }).open();

    const version = await db.get<{ user_version: number }>('PRAGMA user_version');
    expect(version?.user_version).toBe(MIGRATIONS.length);
    const fk = await db.get<{ foreign_keys: number }>('PRAGMA foreign_keys');
    expect(fk?.foreign_keys).toBe(1);
  });

  it('refuses to open when encryption is not active, and touches nothing', async () => {
    const connection = fakeConnection({ withCipher: false });
    const opening = createDatabaseLifecycle({
      keyStore: createMemoryKeyStore(),
      randomBytes: fixedRandom().randomBytes,
      openConnection: connection.open,
      ...noDatabaseFile,
    }).open();

    await expect(opening).rejects.toBeInstanceOf(StorageError);
    await expect(opening).rejects.toMatchObject({ code: 'storage.encryptionUnavailable' });
    expect(connection.closed).toBe(1);
    expect(connection.statements.some((sql) => /CREATE TABLE/i.test(sql))).toBe(false);
  });

  it('refuses a malformed stored key without opening the database', async () => {
    const connection = fakeConnection({ withCipher: true });
    const opening = createDatabaseLifecycle({
      keyStore: createMemoryKeyStore({ [DATABASE_KEY_NAME]: `abc"; DROP TABLE meal; --` }),
      randomBytes: fixedRandom().randomBytes,
      openConnection: connection.open,
      ...noDatabaseFile,
    }).open();

    await expect(opening).rejects.toMatchObject({ code: 'storage.invalidKey' });
    expect(connection.opened).toBe(0);
  });
});
