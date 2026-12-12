import type { Instant } from '@/domain/time';

import type { SqlDriver } from '../sql-driver';

const NOTICE_ACCEPTED_AT = 'notice_accepted_at_utc';
const OFF_LOOKUPS = 'off_lookups';

/** Answer to the lookup notice; null while unanswered (spec 2, FR-017). */
export type LookupPreference = 'enabled' | 'disabled';

export interface AppStateRepository {
  noticeAcceptedAt(): Promise<Instant | null>;
  acceptNotice(): Promise<void>;
  lookupPreference(): Promise<LookupPreference | null>;
  setLookupPreference(value: LookupPreference): Promise<void>;
}

/** Small app settings kept inside the encrypted database, so a full wipe clears them too. */
export function createAppStateRepository(
  db: SqlDriver,
  deps: { now: () => Instant },
): AppStateRepository {
  async function read(key: string): Promise<string | null> {
    const row = await db.get<{ value: string }>('SELECT value FROM app_state WHERE key = ?', [key]);
    return row?.value ?? null;
  }

  async function write(key: string, value: string): Promise<void> {
    await db.run(
      `INSERT INTO app_state (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [key, value],
    );
  }

  return {
    async noticeAcceptedAt() {
      const value = await read(NOTICE_ACCEPTED_AT);
      return value === null ? null : Number(value);
    },
    async acceptNotice() {
      await write(NOTICE_ACCEPTED_AT, String(deps.now()));
    },
    async lookupPreference() {
      const value = await read(OFF_LOOKUPS);
      return value === 'enabled' || value === 'disabled' ? value : null;
    },
    async setLookupPreference(value) {
      await write(OFF_LOOKUPS, value);
    },
  };
}
