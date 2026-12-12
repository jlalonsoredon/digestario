import { assertCanMarkSymptomFree, type DayStatus, dayStatus } from '@/domain/day';
import type { LocalDate } from '@/domain/time';

import type { SqlDriver, SqlExecutor } from '../sql-driver';
import type { RepositoryDeps } from './meal-repository';

export interface DayRepository {
  status(date: LocalDate): Promise<DayStatus>;
  /** Today is the device's local date, passed in so the rule does not depend on a clock here. */
  markSymptomFree(date: LocalDate, today: LocalDate): Promise<void>;
  unmarkSymptomFree(date: LocalDate): Promise<void>;
}

async function symptomCount(db: SqlExecutor, date: LocalDate): Promise<number> {
  const row = await db.get<{ n: number }>(
    'SELECT COUNT(*) AS n FROM symptom WHERE local_date = ?',
    [date],
  );
  return row?.n ?? 0;
}

export async function isMarkedSymptomFree(db: SqlExecutor, date: LocalDate): Promise<boolean> {
  const row = await db.get<{ n: number }>(
    'SELECT COUNT(*) AS n FROM symptom_free_day WHERE local_date = ?',
    [date],
  );
  return (row?.n ?? 0) > 0;
}

export function createDayRepository(
  db: SqlDriver,
  deps: Pick<RepositoryDeps, 'now'>,
): DayRepository {
  return {
    async status(date) {
      return dayStatus({
        symptomCount: await symptomCount(db, date),
        markedSymptomFree: await isMarkedSymptomFree(db, date),
      });
    },

    async markSymptomFree(date, today) {
      await db.transaction(async (tx) => {
        assertCanMarkSymptomFree(date, today, await symptomCount(tx, date));
        await tx.run(
          `INSERT INTO symptom_free_day (local_date, marked_at_utc) VALUES (?, ?)
           ON CONFLICT(local_date) DO NOTHING`,
          [date, deps.now()],
        );
      });
    },

    async unmarkSymptomFree(date) {
      await db.run('DELETE FROM symptom_free_day WHERE local_date = ?', [date]);
    },
  };
}
