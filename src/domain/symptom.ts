import { DomainError } from './errors';
import { cleanNotes } from './meal';
import {
  assertNotFuture,
  type Instant,
  type LocalDate,
  localDateOf,
  type RecordedTime,
} from './time';

export const SYMPTOM_TYPES = [
  'abdominal_pain',
  'bloating',
  'gas',
  'diarrhea',
  'constipation',
  'nausea',
  'vomiting',
  'heartburn_reflux',
  'other',
] as const;
export type SymptomType = (typeof SYMPTOM_TYPES)[number];

export const OTHER_DESCRIPTION_MAX = 60;
export const SYMPTOM_NOTES_MAX = 1000;
export const INTENSITY_MIN = 0;
export const INTENSITY_MAX = 10;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
export const MAX_SYMPTOM_DURATION_MS = 72 * HOUR_MS;
export const AUTO_CLOSE_AFTER_MS = 10 * HOUR_MS;

/** How the user gave the end: not yet, as a time, or as a duration (FR-014, FR-015). */
export type SymptomEnd =
  { kind: 'ongoing' } | { kind: 'at'; utc: Instant } | { kind: 'duration'; minutes: number };

/** What the user filled in. `null` means "not chosen yet". */
export interface SymptomInput {
  type: SymptomType | null;
  otherDescription: string;
  startedAt: RecordedTime;
  intensity: number | null;
  end: SymptomEnd;
  notes: string;
}

export interface ValidSymptom {
  type: SymptomType;
  otherDescription: string | null;
  startedAt: RecordedTime;
  localDate: LocalDate;
  intensity: number;
  endedAtUtc: Instant | null;
  notes: string | null;
}

function endInstant(start: Instant, end: SymptomEnd): Instant | null {
  switch (end.kind) {
    case 'ongoing':
      return null;
    case 'at':
      return end.utc;
    case 'duration':
      return start + end.minutes * MINUTE_MS;
  }
}

export function validateSymptom(input: SymptomInput, now: Instant): ValidSymptom {
  if (input.type === null) throw new DomainError('symptom.typeRequired');
  if (input.intensity === null) throw new DomainError('symptom.intensityRequired');
  if (
    !Number.isInteger(input.intensity) ||
    input.intensity < INTENSITY_MIN ||
    input.intensity > INTENSITY_MAX
  ) {
    throw new DomainError('symptom.intensityOutOfRange');
  }

  let otherDescription: string | null = null;
  if (input.type === 'other') {
    otherDescription = input.otherDescription.trim();
    if (otherDescription === '') throw new DomainError('symptom.otherDescriptionRequired');
    if (otherDescription.length > OTHER_DESCRIPTION_MAX) {
      throw new DomainError('symptom.otherDescriptionTooLong');
    }
  }

  const start = input.startedAt.utc;
  assertNotFuture(start, now);
  const endedAtUtc = endInstant(start, input.end);
  if (endedAtUtc !== null) {
    if (endedAtUtc <= start) throw new DomainError('symptom.endNotAfterStart');
    if (endedAtUtc - start > MAX_SYMPTOM_DURATION_MS) {
      throw new DomainError('symptom.durationTooLong');
    }
    assertNotFuture(endedAtUtc, now);
  }

  return {
    type: input.type,
    otherDescription,
    startedAt: input.startedAt,
    localDate: localDateOf(input.startedAt),
    intensity: input.intensity,
    endedAtUtc,
    notes: cleanNotes(
      input.notes,
      SYMPTOM_NOTES_MAX,
      () => new DomainError('symptom.notesTooLong'),
    ),
  };
}

/** An ongoing symptom is closed by the app once it has lasted 10 hours (FR-016). */
export function isOverdue(startUtc: Instant, now: Instant): boolean {
  return now - startUtc >= AUTO_CLOSE_AFTER_MS;
}

export function autoCloseEnd(startUtc: Instant): Instant {
  return startUtc + AUTO_CLOSE_AFTER_MS;
}

/** The "closed automatically" mark survives an edit only if the end is left as it was (FR-017). */
export function keepsAutoClosedMark(
  previous: { endedAtUtc: Instant | null; autoClosed: boolean },
  nextEndedAtUtc: Instant | null,
): boolean {
  return previous.autoClosed && previous.endedAtUtc === nextEndedAtUtc;
}
