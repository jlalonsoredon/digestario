import { isNormalizedBarcode } from './barcode';
import { DomainError } from './errors';
import { cleanFoodName, normalizeFoodName } from './food-name';
import { cleanNotes, FOOD_NAME_MAX, MEAL_NOTES_MAX } from './meal';

/** Units of an optional amount (research R11, data-model.md recipe_ingredient.unit). */
export const UNITS = ['g', 'ml', 'unit'] as const;
export type Unit = (typeof UNITS)[number];

export interface Amount {
  quantity: number;
  unit: Unit;
}

export const RECIPE_NAME_MAX = FOOD_NAME_MAX;
export const RECIPE_NOTES_MAX = MEAL_NOTES_MAX;
/** Largest quantity or final weight accepted (research R11). */
export const AMOUNT_MAX = 100_000;

/** A catalog ingredient, or a new one that is added to the catalog on save (FR-007). */
export type IngredientRef =
  { kind: 'existing'; id: string } | { kind: 'new'; name: string; barcode?: string };

export type ValidIngredientRef =
  | { kind: 'existing'; id: string }
  | { kind: 'new'; name: string; nameNormalized: string; barcode?: string };

/** What the user filled in (contracts/storage.md). */
export interface RecipeInput {
  name: string;
  /** In the order the user chose. */
  ingredients: { ingredient: IngredientRef; amount: Amount | null }[];
  finalWeightG: number | null;
  notes: string;
}

/** A recipe that passed every rule, ready to be stored. */
export interface ValidRecipe {
  name: string;
  nameNormalized: string;
  ingredients: { ingredient: ValidIngredientRef; amount: Amount | null }[];
  finalWeightG: number | null;
  notes: string | null;
}

function isValidNumber(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= AMOUNT_MAX;
}

const QUANTITY_PATTERN = /^\d+([.,]\d+)?$/;

/**
 * Reads a quantity typed by the user: comma or dot as decimal mark; empty means "no amount".
 * Zero, negative, non-numeric or over 100 000 is an error (research R11).
 */
export function parseQuantity(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  if (!QUANTITY_PATTERN.test(trimmed)) throw new DomainError('recipe.quantityInvalid');
  const value = Number(trimmed.replace(',', '.'));
  if (!isValidNumber(value)) throw new DomainError('recipe.quantityInvalid');
  return value;
}

function validateAmount(amount: Amount | null): Amount | null {
  if (amount === null) return null;
  if (!isValidNumber(amount.quantity) || !(UNITS as readonly string[]).includes(amount.unit)) {
    throw new DomainError('recipe.quantityInvalid');
  }
  return { quantity: amount.quantity, unit: amount.unit };
}

/** Cleans and checks a new ingredient's name and barcode (data-model.md ingredient). */
export function validateIngredientRef(ref: IngredientRef): ValidIngredientRef {
  if (ref.kind === 'existing') return { kind: 'existing', id: ref.id };
  const name = cleanFoodName(ref.name);
  if (name === '') throw new DomainError('recipe.ingredientNameEmpty');
  if (name.length > FOOD_NAME_MAX) throw new DomainError('recipe.ingredientNameTooLong');
  const valid: ValidIngredientRef = { kind: 'new', name, nameNormalized: normalizeFoodName(name) };
  if (ref.barcode === undefined) return valid;
  if (!isNormalizedBarcode(ref.barcode)) throw new DomainError('barcode.invalid');
  return { ...valid, barcode: ref.barcode };
}

/** FR-002: a clean, non-empty recipe name of at most RECIPE_NAME_MAX characters. */
export function validateRecipeName(raw: string): { name: string; nameNormalized: string } {
  const name = cleanFoodName(raw);
  if (name === '') throw new DomainError('recipe.nameEmpty');
  if (name.length > RECIPE_NAME_MAX) throw new DomainError('recipe.nameTooLong');
  return { name, nameNormalized: normalizeFoodName(name) };
}

export function validateRecipe(input: RecipeInput): ValidRecipe {
  const { name } = validateRecipeName(input.name);
  if (input.ingredients.length === 0) throw new DomainError('recipe.noIngredients');

  const ingredients = input.ingredients.map((line) => ({
    ingredient: validateIngredientRef(line.ingredient),
    amount: validateAmount(line.amount),
  }));

  if (input.finalWeightG !== null && !isValidNumber(input.finalWeightG)) {
    throw new DomainError('recipe.finalWeightInvalid');
  }

  return {
    name,
    nameNormalized: normalizeFoodName(name),
    ingredients,
    finalWeightG: input.finalWeightG,
    notes: cleanNotes(input.notes, RECIPE_NOTES_MAX, () => new DomainError('recipe.notesTooLong')),
  };
}

/** FR-013: only a deactivated recipe that no meal uses can be deleted for good. */
export function canDeleteRecipe(usage: { archived: boolean; meals: number }): boolean {
  return usage.archived && usage.meals === 0;
}

/** FR-013: only a deactivated ingredient that no recipe and no meal uses. */
export function canDeleteIngredient(usage: {
  archived: boolean;
  recipes: number;
  meals: number;
}): boolean {
  return usage.archived && usage.recipes === 0 && usage.meals === 0;
}

/** FR-012: whether `name` is already taken by an active item (normalized names). */
export function reactivationConflict(name: string, activeNormalizedNames: string[]): boolean {
  return activeNormalizedNames.includes(normalizeFoodName(name));
}
