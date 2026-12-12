import { DomainError } from './errors';
import { compareLocalDates, type LocalDate } from './time';

export const DAY_STATUSES = ['with_symptoms', 'symptom_free', 'no_data'] as const;
export type DayStatus = (typeof DAY_STATUSES)[number];

/**
 * A day with a symptom that started on it has symptoms; otherwise it is symptom free only if
 * the user said so. A day without data is never treated as symptom free (FR-022).
 */
export function dayStatus(day: { symptomCount: number; markedSymptomFree: boolean }): DayStatus {
  if (day.symptomCount > 0) return 'with_symptoms';
  return day.markedSymptomFree ? 'symptom_free' : 'no_data';
}

/** FR-019 and FR-020: today or earlier, and no symptom that started that day. */
export function assertCanMarkSymptomFree(
  date: LocalDate,
  today: LocalDate,
  symptomCount: number,
): void {
  if (compareLocalDates(date, today) > 0) throw new DomainError('day.inFuture');
  if (symptomCount > 0) throw new DomainError('day.hasSymptoms');
}
