import {
  bytesToHex,
  DATABASE_KEY_BYTES,
  DATABASE_KEY_NAME,
  isValidKeyHex,
  type KeyStore,
  WIPE_PENDING_NAME,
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
  databaseExists(): Promise<boolean>;
  deleteDatabase(): Promise<void>;
}

export interface DatabaseLifecycle {
  open(): Promise<SqlDriver>;
  /** Crypto-shreds everything (research R4): the key goes first, then the file. */
  wipeAll(db: SqlDriver): Promise<void>;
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

  async function finishWipe(): Promise<void> {
    await deps.keyStore.delete(DATABASE_KEY_NAME);
    if (await deps.databaseExists()) await deps.deleteDatabase();
    await deps.keyStore.delete(WIPE_PENDING_NAME);
  }

  async function recoverPendingWipe(): Promise<void> {
    const pending = (await deps.keyStore.get(WIPE_PENDING_NAME)) !== null;
    const orphanFile =
      (await deps.keyStore.get(DATABASE_KEY_NAME)) === null && (await deps.databaseExists());
    if (pending || orphanFile) await finishWipe();
  }

  return {
    async wipeAll(db) {
      await deps.keyStore.set(WIPE_PENDING_NAME, '1');
      await db.close();
      await finishWipe();
    },

    async open() {
      await recoverPendingWipe();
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
