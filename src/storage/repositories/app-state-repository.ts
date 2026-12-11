import type { Instant } from '@/domain/time';

import type { SqlDriver } from '../sql-driver';

const NOTICE_ACCEPTED_AT = 'notice_accepted_at_utc';

export interface AppStateRepository {
  noticeAcceptedAt(): Promise<Instant | null>;
  acceptNotice(): Promise<void>;
}

/** Small app settings kept inside the encrypted database, so a full wipe clears them too. */
export function createAppStateRepository(
  db: SqlDriver,
  deps: { now: () => Instant },
): AppStateRepository {
  return {
    async noticeAcceptedAt() {
      const row = await db.get<{ value: string }>('SELECT value FROM app_state WHERE key = ?', [
        NOTICE_ACCEPTED_AT,
      ]);
      return row === null ? null : Number(row.value);
    },
    async acceptNotice() {
      await db.run(
        `INSERT INTO app_state (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [NOTICE_ACCEPTED_AT, String(deps.now())],
      );
    },
  };
}
