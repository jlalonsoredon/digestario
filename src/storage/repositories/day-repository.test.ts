import type { SymptomInput } from '@/domain/symptom';

import { openTestDatabase, sequentialIds } from '../../../test/test-database';
import { createDayRepository } from './day-repository';
import { createSymptomRepository } from './symptom-repository';

const NOW = Date.parse('2026-12-12T18:00:00Z');
const TODAY = '2026-12-12';
const MADRID = { tz: 'Europe/Madrid', offsetMin: 60 };

// Fictitious records (CLAUDE.md rule 7).
function symptom(iso: string, overrides: Partial<SymptomInput> = {}): SymptomInput {
  return {
    type: 'bloating',
    otherDescription: '',
    startedAt: { utc: Date.parse(iso), ...MADRID },
    intensity: 5,
    end: { kind: 'ongoing' },
    notes: '',
    ...overrides,
  };
}

async function setup() {
  const db = await openTestDatabase();
  const deps = { newId: sequentialIds('s'), now: () => NOW };
  return {
    db,
    days: createDayRepository(db, deps),
    symptoms: createSymptomRepository(db, deps),
  };
}

const marked = async (db: Awaited<ReturnType<typeof setup>>['db'], date: string) =>
  (
    await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM symptom_free_day WHERE local_date = ?', [
      date,
    ])
  )?.n === 1;

describe('DayRepository (FR-019 to FR-022)', () => {
  it('reports "no data" for an empty day', async () => {
    const { days } = await setup();
    expect(await days.status('2026-12-10')).toBe('no_data');
  });

  it('marks and unmarks a day as symptom free', async () => {
    const { days, db } = await setup();
    await days.markSymptomFree('2026-12-10', TODAY);
    expect(await days.status('2026-12-10')).toBe('symptom_free');
    expect(await marked(db, '2026-12-10')).toBe(true);

    await days.unmarkSymptomFree('2026-12-10');
    expect(await days.status('2026-12-10')).toBe('no_data');
  });

  it('marking twice keeps one mark', async () => {
    const { days, db } = await setup();
    await days.markSymptomFree(TODAY, TODAY);
    await days.markSymptomFree(TODAY, TODAY);
    const row = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM symptom_free_day');
    expect(row?.n).toBe(1);
  });

  it('refuses to mark a day with symptoms, or a future day', async () => {
    const { days, symptoms, db } = await setup();
    await symptoms.create(symptom('2026-12-11T10:00:00Z'));
    expect(await days.status('2026-12-11')).toBe('with_symptoms');
    await expect(days.markSymptomFree('2026-12-11', TODAY)).rejects.toMatchObject({
      code: 'day.hasSymptoms',
    });
    await expect(days.markSymptomFree('2026-12-13', TODAY)).rejects.toMatchObject({
      code: 'day.inFuture',
    });
    expect(await marked(db, '2026-12-11')).toBe(false);
    expect(await marked(db, '2026-12-13')).toBe(false);
  });

  it('allows marking the day after a symptom that started at 23:00 (scenario 5)', async () => {
    const { days, symptoms } = await setup();
    await symptoms.create(
      symptom('2026-12-10T22:00:00Z', { end: { kind: 'duration', minutes: 180 } }),
    );
    await days.markSymptomFree('2026-12-11', TODAY);
    expect(await days.status('2026-12-11')).toBe('symptom_free');
    expect(await days.status('2026-12-10')).toBe('with_symptoms');
  });
});

describe('creating a symptom on a symptom-free day (FR-021)', () => {
  it('is refused unless the user confirms removing the mark', async () => {
    const { days, symptoms, db } = await setup();
    await days.markSymptomFree('2026-12-11', TODAY);

    await expect(symptoms.create(symptom('2026-12-11T10:00:00Z'))).rejects.toMatchObject({
      code: 'symptom.dayMarkedSymptomFree',
    });
    const count = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM symptom');
    expect(count?.n).toBe(0);
    expect(await marked(db, '2026-12-11')).toBe(true);
  });

  it('saves the symptom and removes the mark when confirmed', async () => {
    const { days, symptoms, db } = await setup();
    await days.markSymptomFree('2026-12-11', TODAY);

    await symptoms.create(symptom('2026-12-11T10:00:00Z'), { clearSymptomFree: true });

    expect(await marked(db, '2026-12-11')).toBe(false);
    expect(await days.status('2026-12-11')).toBe('with_symptoms');
  });

  it('also applies when an edit moves a symptom to a marked day', async () => {
    const { days, symptoms, db } = await setup();
    const created = await symptoms.create(symptom('2026-12-10T10:00:00Z'));
    await days.markSymptomFree('2026-12-11', TODAY);

    await expect(
      symptoms.update(created.id, symptom('2026-12-11T10:00:00Z')),
    ).rejects.toMatchObject({ code: 'symptom.dayMarkedSymptomFree' });
    await symptoms.update(created.id, symptom('2026-12-11T10:00:00Z'), { clearSymptomFree: true });
    expect(await marked(db, '2026-12-11')).toBe(false);
  });
});
