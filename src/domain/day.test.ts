import { assertCanMarkSymptomFree, DAY_STATUSES, dayStatus } from './day';
import { DomainError, type DomainErrorCode } from './errors';
import { localDateOf } from './time';

function codeOf(run: () => unknown): DomainErrorCode | null {
  try {
    run();
    return null;
  } catch (error) {
    if (error instanceof DomainError) return error.code;
    throw error;
  }
}

describe('dayStatus (FR-022)', () => {
  it('has three states', () => {
    expect(DAY_STATUSES).toEqual(['with_symptoms', 'symptom_free', 'no_data']);
  });

  it('is "with symptoms" when a symptom started that day, even if it was marked', () => {
    expect(dayStatus({ symptomCount: 1, markedSymptomFree: false })).toBe('with_symptoms');
    expect(dayStatus({ symptomCount: 2, markedSymptomFree: true })).toBe('with_symptoms');
  });

  it('is "symptom free" only when the user marked it', () => {
    expect(dayStatus({ symptomCount: 0, markedSymptomFree: true })).toBe('symptom_free');
  });

  it('is "no data" when nothing was recorded: never "symptom free" (scenario 2)', () => {
    expect(dayStatus({ symptomCount: 0, markedSymptomFree: false })).toBe('no_data');
  });
});

describe('assertCanMarkSymptomFree (FR-019, FR-020)', () => {
  const TODAY = '2026-12-12';

  it('allows today and past days without symptoms', () => {
    expect(() => assertCanMarkSymptomFree('2026-12-12', TODAY, 0)).not.toThrow();
    expect(() => assertCanMarkSymptomFree('2026-11-30', TODAY, 0)).not.toThrow();
  });

  it('rejects a day with a symptom that started that day', () => {
    expect(codeOf(() => assertCanMarkSymptomFree('2026-12-11', TODAY, 1))).toBe('day.hasSymptoms');
  });

  it('rejects a future day', () => {
    expect(codeOf(() => assertCanMarkSymptomFree('2026-12-13', TODAY, 0))).toBe('day.inFuture');
  });

  it('counts a symptom from 23:00 to 02:00 only on the day it started (scenario 5)', () => {
    const start = { utc: Date.parse('2026-12-10T22:00:00Z'), offsetMin: 60 }; // 23:00 Madrid
    expect(localDateOf(start)).toBe('2026-12-10');
    // The next day has no symptom that started on it, so it can be marked.
    expect(() => assertCanMarkSymptomFree('2026-12-11', TODAY, 0)).not.toThrow();
  });
});
