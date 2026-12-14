import { isNormalizedBarcode } from './barcode';
import type { DishSnapshot } from './dish';
import { DomainError } from './errors';
import { cleanFoodName, normalizeFoodName } from './food-name';
import {
  assertNotFuture,
  type Instant,
  type LocalDate,
  localDateOf,
  type RecordedTime,
} from './time';

export const MEAL_TYPES = [
  'breakfast',
  'mid_morning',
  'lunch',
  'afternoon_snack',
  'dinner',
  'snack',
] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const PORTIONS = ['small', 'normal', 'large'] as const;
export type Portion = (typeof PORTIONS)[number];

export const FOOD_NAME_MAX = 100;
export const MEAL_NOTES_MAX = 1000;

/** What the user filled in. */
export interface MealInput {
  eatenAt: RecordedTime;
  mealType: MealType | null;
  /**
   * `barcode`: normalized code the food was filled from (spec 2, FR-013); absent if typed.
   * `dish`: the recipe copy of a dish (spec 3, FR-016); absent for a loose food.
   */
  items: { name: string; portion: Portion | null; barcode?: string; dish?: DishSnapshot }[];
  notes: string;
}

/** A meal that passed every rule, ready to be stored. */
export interface ValidMeal {
  eatenAt: RecordedTime;
  localDate: LocalDate;
  mealType: MealType | null;
  items: {
    name: string;
    nameNormalized: string;
    portion: Portion | null;
    barcode?: string;
    dish?: DishSnapshot;
  }[];
  notes: string | null;
}

/** Meal type proposed for a local hour (FR-005). */
export function proposeMealType(hour: number): MealType {
  if (hour < 5) return 'snack';
  if (hour < 11) return 'breakfast';
  if (hour < 13) return 'mid_morning';
  if (hour < 16) return 'lunch';
  if (hour < 20) return 'afternoon_snack';
  return 'dinner';
}

/** Empty notes become null; length is checked after trimming. */
export function cleanNotes(notes: string, max: number, tooLong: () => DomainError): string | null {
  const trimmed = notes.trim();
  if (trimmed.length > max) throw tooLong();
  return trimmed === '' ? null : trimmed;
}

export function validateMeal(input: MealInput, now: Instant): ValidMeal {
  assertNotFuture(input.eatenAt.utc, now);

  const items = input.items
    .map((item) => ({
      name: cleanFoodName(item.name),
      portion: item.portion,
      barcode: item.barcode,
      dish: item.dish,
    }))
    // fully empty rows are ignored
    .filter(
      (item) =>
        item.name !== '' ||
        item.portion !== null ||
        item.barcode !== undefined ||
        item.dish !== undefined,
    );
  if (items.length === 0) throw new DomainError('meal.noItems');

  const validItems = items.map((item) => {
    if (item.name === '') throw new DomainError('meal.itemNameEmpty');
    if (item.name.length > FOOD_NAME_MAX) throw new DomainError('meal.itemNameTooLong');
    if (item.barcode !== undefined && !isNormalizedBarcode(item.barcode)) {
      throw new DomainError('barcode.invalid');
    }
    if (item.dish !== undefined && item.dish.ingredients.length === 0) {
      throw new DomainError('meal.dishWithoutIngredients');
    }
    const valid: ValidMeal['items'][number] = {
      name: item.name,
      nameNormalized: normalizeFoodName(item.name),
      portion: item.portion,
    };
    if (item.barcode !== undefined) valid.barcode = item.barcode;
    if (item.dish !== undefined) valid.dish = item.dish;
    return valid;
  });

  return {
    eatenAt: input.eatenAt,
    localDate: localDateOf(input.eatenAt),
    mealType: input.mealType,
    items: validItems,
    notes: cleanNotes(input.notes, MEAL_NOTES_MAX, () => new DomainError('meal.notesTooLong')),
  };
}
