import {
  AUTO_CLOSE_AFTER_MS,
  keepsAutoClosedMark,
  type SymptomInput,
  type SymptomType,
  validateSymptom,
} from '@/domain/symptom';
import type { Instant, LocalDate, RecordedTime } from '@/domain/time';

import type { SqlDriver } from '../sql-driver';
import type { RepositoryDeps } from './meal-repository';

export interface Symptom {
  id: string;
  type: SymptomType;
  otherDescription: string | null;
  startedAt: RecordedTime;
  localDate: LocalDate;
  intensity: number;
  /** null while the symptom is ongoing. */
  endedAtUtc: Instant | null;
  autoClosed: boolean;
  notes: string | null;
}

export interface SymptomRepository {
  create(input: SymptomInput): Promise<Symptom>;
  get(id: string): Promise<Symptom | null>;
  update(id: string, input: SymptomInput): Promise<Symptom>;
  listByLocalDate(date: LocalDate): Promise<Symptom[]>;
  /** Closes symptoms ongoing for 10 h or more (FR-016). Returns how many were closed. */
  autoCloseOverdue(now: Instant): Promise<number>;
}

type SymptomRow = {
  id: string;
  type: string;
  other_description: string | null;
  started_at_utc: number;
  started_at_tz: string;
  started_at_offset_min: number;
  local_date: string;
  intensity: number;
  ended_at_utc: number | null;
  auto_closed: number;
  notes: string | null;
};

const COLUMNS = `id, type, other_description, started_at_utc, started_at_tz, started_at_offset_min,
  local_date, intensity, ended_at_utc, auto_closed, notes`;

function fromRow(row: SymptomRow): Symptom {
  return {
    id: row.id,
    type: row.type as SymptomType,
    otherDescription: row.other_description,
    startedAt: {
      utc: row.started_at_utc,
      tz: row.started_at_tz,
      offsetMin: row.started_at_offset_min,
    },
    localDate: row.local_date,
    intensity: row.intensity,
    endedAtUtc: row.ended_at_utc,
    autoClosed: row.auto_closed === 1,
    notes: row.notes,
  };
}

export function createSymptomRepository(db: SqlDriver, deps: RepositoryDeps): SymptomRepository {
  async function get(id: string): Promise<Symptom | null> {
    const row = await db.get<SymptomRow>(`SELECT ${COLUMNS} FROM symptom WHERE id = ?`, [id]);
    return row === null ? null : fromRow(row);
  }

  return {
    get,

    async create(input) {
      const now = deps.now();
      const valid = validateSymptom(input, now);
      const symptom: Symptom = { id: deps.newId(), ...valid, autoClosed: false };
      await db.run(
        `INSERT INTO symptom (${COLUMNS}, created_at_utc, updated_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        [
          symptom.id,
          symptom.type,
          symptom.otherDescription,
          symptom.startedAt.utc,
          symptom.startedAt.tz,
          symptom.startedAt.offsetMin,
          symptom.localDate,
          symptom.intensity,
          symptom.endedAtUtc,
          symptom.notes,
          now,
          now,
        ],
      );
      return symptom;
    },

    async update(id, input) {
      const now = deps.now();
      const valid = validateSymptom(input, now);
      const updated = await db.transaction(async (tx) => {
        const previous = await tx.get<{ ended_at_utc: number | null; auto_closed: number }>(
          'SELECT ended_at_utc, auto_closed FROM symptom WHERE id = ?',
          [id],
        );
        if (previous === null) throw new Error('Symptom not found');
        const autoClosed = keepsAutoClosedMark(
          { endedAtUtc: previous.ended_at_utc, autoClosed: previous.auto_closed === 1 },
          valid.endedAtUtc,
        );
        await tx.run(
          `UPDATE symptom SET type = ?, other_description = ?, started_at_utc = ?,
             started_at_tz = ?, started_at_offset_min = ?, local_date = ?, intensity = ?,
             ended_at_utc = ?, auto_closed = ?, notes = ?, updated_at_utc = ?
           WHERE id = ?`,
          [
            valid.type,
            valid.otherDescription,
            valid.startedAt.utc,
            valid.startedAt.tz,
            valid.startedAt.offsetMin,
            valid.localDate,
            valid.intensity,
            valid.endedAtUtc,
            autoClosed ? 1 : 0,
            valid.notes,
            now,
            id,
          ],
        );
        return { id, ...valid, autoClosed };
      });
      return updated;
    },

    async listByLocalDate(date) {
      const rows = await db.all<SymptomRow>(
        `SELECT ${COLUMNS} FROM symptom WHERE local_date = ?
         ORDER BY started_at_utc, created_at_utc`,
        [date],
      );
      return rows.map(fromRow);
    },

    async autoCloseOverdue(now) {
      return db.transaction(async (tx) => {
        const due = await tx.get<{ n: number }>(
          `SELECT COUNT(*) AS n FROM symptom
           WHERE ended_at_utc IS NULL AND started_at_utc <= ?`,
          [now - AUTO_CLOSE_AFTER_MS],
        );
        if (!due || due.n === 0) return 0;
        await tx.run(
          `UPDATE symptom SET ended_at_utc = started_at_utc + ?, auto_closed = 1, updated_at_utc = ?
           WHERE ended_at_utc IS NULL AND started_at_utc <= ?`,
          [AUTO_CLOSE_AFTER_MS, now, now - AUTO_CLOSE_AFTER_MS],
        );
        return due.n;
      });
    },
  };
}
