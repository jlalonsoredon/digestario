/**
 * Stable codes for domain validation errors. The UI translates them with src/i18n.
 * Messages never include user data (FR-034).
 */
export type DomainErrorCode =
  | 'time.inFuture'
  | 'meal.noItems'
  | 'meal.itemNameEmpty'
  | 'meal.itemNameTooLong'
  | 'meal.notesTooLong'
  | 'symptom.otherDescriptionRequired'
  | 'symptom.otherDescriptionTooLong'
  | 'symptom.intensityOutOfRange'
  | 'symptom.endNotAfterStart'
  | 'symptom.durationTooLong'
  | 'symptom.notesTooLong'
  | 'day.hasSymptoms';

export class DomainError extends Error {
  readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode) {
    super(code);
    this.name = 'DomainError';
    this.code = code;
  }
}
