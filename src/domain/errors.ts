/**
 * Stable codes for domain validation errors. The UI translates them with src/i18n.
 * Messages never include user data (FR-034).
 */
export const DOMAIN_ERROR_CODES = [
  'time.inFuture',
  'meal.noItems',
  'meal.itemNameEmpty',
  'meal.itemNameTooLong',
  'meal.notesTooLong',
  'symptom.typeRequired',
  'symptom.intensityRequired',
  'symptom.otherDescriptionRequired',
  'symptom.otherDescriptionTooLong',
  'symptom.intensityOutOfRange',
  'symptom.endNotAfterStart',
  'symptom.durationTooLong',
  'symptom.notesTooLong',
  'symptom.dayMarkedSymptomFree',
  'day.hasSymptoms',
  'day.inFuture',
  'barcode.invalid',
  'recipe.nameEmpty',
  'recipe.nameTooLong',
  'recipe.noIngredients',
  'recipe.ingredientNameEmpty',
  'recipe.ingredientNameTooLong',
  'recipe.quantityInvalid',
  'recipe.finalWeightInvalid',
  'recipe.notesTooLong',
  'recipe.nameTaken',
  'meal.dishWithoutIngredients',
  'ingredient.nameTaken',
  'dish.lastIngredient',
  'recipe.archived',
  'recipe.inUse',
  'recipe.notArchived',
  'ingredient.inUse',
  'ingredient.notArchived',
] as const;

export type DomainErrorCode = (typeof DOMAIN_ERROR_CODES)[number];

export class DomainError extends Error {
  readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode) {
    super(code);
    this.name = 'DomainError';
    this.code = code;
  }
}
