// App wiring of the storage layer to Expo native modules. Logic lives in lifecycle.ts and
// is tested with node:sqlite; this file is only verified on a device (quickstart).
import { getRandomBytesAsync } from 'expo-crypto';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import {
  defaultDatabaseDirectory,
  deleteDatabaseAsync,
  openDatabaseAsync,
  type SQLiteDatabase,
} from 'expo-sqlite';

import type { KeyStore } from './key-store';
import { createDatabaseLifecycle, type DatabaseLifecycle } from './lifecycle';
import type { RawSqlConnection, SqlValue } from './sql-driver';

export const DATABASE_NAME = 'digestario.db';

function toRawConnection(db: SQLiteDatabase): RawSqlConnection {
  const bind = (params: readonly SqlValue[] = []) => [...params];
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params) => {
      await db.runAsync(sql, bind(params));
    },
    all: (sql, params) => db.getAllAsync(sql, bind(params)),
    get: (sql, params) => db.getFirstAsync(sql, bind(params)),
    close: () => db.closeAsync(),
  };
}

const secureKeyStore: KeyStore = {
  get: (name) => SecureStore.getItemAsync(name),
  set: (name, value) => SecureStore.setItemAsync(name, value),
  delete: (name) => SecureStore.deleteItemAsync(name),
};

// Only used to know whether the file exists; expo-file-system's network APIs are not used.
function databaseFile(): File {
  return new File(`file://${defaultDatabaseDirectory as string}`, DATABASE_NAME);
}

export function createExpoDatabaseLifecycle(): DatabaseLifecycle {
  return createDatabaseLifecycle({
    keyStore: secureKeyStore,
    randomBytes: (count) => getRandomBytesAsync(count),
    openConnection: async () => toRawConnection(await openDatabaseAsync(DATABASE_NAME)),
    databaseExists: async () => databaseFile().exists,
    deleteDatabase: () => deleteDatabaseAsync(DATABASE_NAME),
  });
}
