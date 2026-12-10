import { DomainError, type DomainErrorCode } from './errors';
import {
  AUTO_CLOSE_AFTER_MS,
  autoCloseEnd,
  isOverdue,
  keepsAutoClosedMark,
  MAX_SYMPTOM_DURATION_MS,
  OTHER_DESCRIPTION_MAX,
  SYMPTOM_NOTES_MAX,
  SYMPTOM_TYPES,
  type SymptomInput,
  validateSymptom,
} from './symptom';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-10T20:00:00Z');
const MADRID = { tz: 'Europe/Madrid', offsetMin: 60 };
const START = Date.parse('2026-12-10T13:00:00Z'); // 14:00 in Madrid

function input(overrides: Partial<SymptomInput> = {}): SymptomInput {
  return {
    type: 'bloating',
    otherDescription: '',
    startedAt: { utc: START, ...MADRID },
    intensity: 6,
    end: { kind: 'at', utc: START + 2.5 * HOUR },
    notes: '',
    ...overrides,
  };
}

function codeOf(run: () => unknown): DomainErrorCode | null {
  try {
    run();
    return null;
  } catch (error) {
    if (error instanceof DomainError) return error.code;
    throw error;
  }
}

describe('symptom constants', () => {
  it('match the specification', () => {
    expect(SYMPTOM_TYPES).toEqual([
      'abdominal_pain',
      'bloating',
      'gas',
      'diarrhea',
      'constipation',
      'nausea',
      'vomiting',
      'heartburn_reflux',
      'other',
    ]);
    expect(OTHER_DESCRIPTION_MAX).toBe(60);
    expect(SYMPTOM_NOTES_MAX).toBe(1000);
    expect(MAX_SYMPTOM_DURATION_MS).toBe(72 * HOUR);
    expect(AUTO_CLOSE_AFTER_MS).toBe(10 * HOUR);
  });
});

describe('validateSymptom', () => {
  it('accepts a closed symptom given by its end time', () => {
    expect(validateSymptom(input(), NOW)).toEqual({
      type: 'bloating',
      otherDescription: null,
      startedAt: { utc: START, ...MADRID },
      localDate: '2026-12-10',
      intensity: 6,
      endedAtUtc: START + 2.5 * HOUR,
      notes: null,
    });
  });

  it('accepts the end as a duration (FR-014)', () => {
    const valid = validateSymptom(input({ end: { kind: 'duration', minutes: 150 } }), NOW);
    expect(valid.endedAtUtc).toBe(START + 2.5 * HOUR);
  });

  it('keeps a symptom without end as ongoing (FR-015)', () => {
    expect(validateSymptom(input({ end: { kind: 'ongoing' } }), NOW).endedAtUtc).toBeNull();
  });

  it('belongs to the local day it started, even if it ends the next day (FR-018)', () => {
    const lateStart = Date.parse('2026-12-09T22:00:00Z'); // 23:00 in Madrid on the 9th
    const valid = validateSymptom(
      input({
        startedAt: { utc: lateStart, ...MADRID },
        end: { kind: 'duration', minutes: 180 },
      }),
      NOW,
    );
    expect(valid.localDate).toBe('2026-12-09');
  });

  it('requires a type and an intensity', () => {
    expect(codeOf(() => validateSymptom(input({ type: null }), NOW))).toBe('symptom.typeRequired');
    expect(codeOf(() => validateSymptom(input({ intensity: null }), NOW))).toBe(
      'symptom.intensityRequired',
    );
  });

  it('accepts whole intensities from 0 to 10 only', () => {
    expect(() => validateSymptom(input({ intensity: 0 }), NOW)).not.toThrow();
    expect(() => validateSymptom(input({ intensity: 10 }), NOW)).not.toThrow();
    for (const wrong of [-1, 11, 5.5]) {
      expect(codeOf(() => validateSymptom(input({ intensity: wrong }), NOW))).toBe(
        'symptom.intensityOutOfRange',
      );
    }
  });

  it('requires a short description for "other" (FR-013)', () => {
    expect(
      codeOf(() => validateSymptom(input({ type: 'other', otherDescription: '  ' }), NOW)),
    ).toBe('symptom.otherDescriptionRequired');
    expect(
      codeOf(() =>
        validateSymptom(input({ type: 'other', otherDescription: 'x'.repeat(61) }), NOW),
      ),
    ).toBe('symptom.otherDescriptionTooLong');
    const valid = validateSymptom(input({ type: 'other', otherDescription: '  Pesadez  ' }), NOW);
    expect(valid.otherDescription).toBe('Pesadez');
  });

  it('drops the description when the type is not "other"', () => {
    const valid = validateSymptom(input({ type: 'gas', otherDescription: 'Pesadez' }), NOW);
    expect(valid.otherDescription).toBeNull();
  });

  it('requires the end to be after the start', () => {
    expect(codeOf(() => validateSymptom(input({ end: { kind: 'at', utc: START } }), NOW))).toBe(
      'symptom.endNotAfterStart',
    );
    expect(
      codeOf(() => validateSymptom(input({ end: { kind: 'duration', minutes: 0 } }), NOW)),
    ).toBe('symptom.endNotAfterStart');
  });

  it('limits the duration to 72 hours (FR-014)', () => {
    const early = { utc: NOW - 80 * HOUR, ...MADRID };
    expect(() =>
      validateSymptom(
        input({ startedAt: early, end: { kind: 'duration', minutes: 72 * 60 } }),
        NOW,
      ),
    ).not.toThrow();
    expect(
      codeOf(() =>
        validateSymptom(
          input({ startedAt: early, end: { kind: 'duration', minutes: 72 * 60 + 1 } }),
          NOW,
        ),
      ),
    ).toBe('symptom.durationTooLong');
  });

  it('rejects a start or an end in the future', () => {
    expect(
      codeOf(() => validateSymptom(input({ startedAt: { utc: NOW + 1, ...MADRID } }), NOW)),
    ).toBe('time.inFuture');
    expect(codeOf(() => validateSymptom(input({ end: { kind: 'at', utc: NOW + 1 } }), NOW))).toBe(
      'time.inFuture',
    );
  });

  it('limits notes to 1000 characters', () => {
    expect(codeOf(() => validateSymptom(input({ notes: 'n'.repeat(1001) }), NOW))).toBe(
      'symptom.notesTooLong',
    );
  });
});

describe('automatic closing (FR-016, FR-017)', () => {
  it('is due once a symptom has been ongoing for 10 hours', () => {
    expect(isOverdue(START, START + 10 * HOUR - 1)).toBe(false);
    expect(isOverdue(START, START + 10 * HOUR)).toBe(true);
  });

  it('ends the symptom 10 hours after it started', () => {
    expect(autoCloseEnd(START)).toBe(START + 10 * HOUR);
  });

  it('keeps the mark only while the end is not corrected', () => {
    const closed = { endedAtUtc: START + 10 * HOUR, autoClosed: true };
    expect(keepsAutoClosedMark(closed, START + 10 * HOUR)).toBe(true);
    expect(keepsAutoClosedMark(closed, START + 3 * HOUR)).toBe(false);
    expect(keepsAutoClosedMark({ ...closed, autoClosed: false }, START + 10 * HOUR)).toBe(false);
  });
});
