import {
  bytesToHex,
  DATABASE_KEY_BYTES,
  DATABASE_KEY_NAME,
  isValidKeyHex,
  type KeyStore,
} from './key-store';
import { prepareDatabase } from './migrations';
import { createSqlDriver, type RawSqlConnection, type SqlDriver } from './sql-driver';
import { StorageError } from './storage-error';

export interface LifecycleDeps {
  keyStore: KeyStore;
  /** Cryptographically secure random bytes (expo-crypto getRandomBytesAsync in the app). */
  randomBytes(count: number): Promise<Uint8Array>;
  /** Opens the database file; the key is applied afterwards. */
  openConnection(): Promise<RawSqlConnection>;
}

export interface DatabaseLifecycle {
  open(): Promise<SqlDriver>;
}

export function createDatabaseLifecycle(deps: LifecycleDeps): DatabaseLifecycle {
  async function databaseKey(): Promise<string> {
    const stored = await deps.keyStore.get(DATABASE_KEY_NAME);
    if (stored !== null) {
      if (!isValidKeyHex(stored)) throw new StorageError('storage.invalidKey');
      return stored;
    }
    const bytes = await deps.randomBytes(DATABASE_KEY_BYTES);
    const key = bytesToHex(bytes);
    if (!isValidKeyHex(key)) throw new StorageError('storage.invalidKey');
    await deps.keyStore.set(DATABASE_KEY_NAME, key);
    return key;
  }

  return {
    async open() {
      const key = await databaseKey();
      const raw = await deps.openConnection();
      try {
        // Raw 256-bit key (no passphrase derivation). The key is validated hex, so it is safe
        // to inline; PRAGMA statements do not accept bound parameters.
        await raw.exec(`PRAGMA key = "x'${key}'"`);
        // Without SQLCipher in the build, PRAGMA key is silently ignored and data would be
        // stored in plain text. cipher_version only answers when encryption is active.
        const cipher = await raw.get('PRAGMA cipher_version');
        if (cipher === null) throw new StorageError('storage.encryptionUnavailable');
      } catch (error) {
        await raw.close();
        throw error;
      }
      const db = createSqlDriver(raw);
      await prepareDatabase(db);
      return db;
    },
  };
}
