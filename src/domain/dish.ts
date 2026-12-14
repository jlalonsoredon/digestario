import { DomainError } from './errors';
import type { OffIngredientPart } from './off-ingredients';
import type { OffProduct } from './off-product';
import type { Amount } from './recipe';

/** Open Food Facts data of a scanned ingredient, as it was when the dish was noted (FR-016). */
export interface OffCopy {
  ingredientsText: string | null;
  allergens: string[] | null;
  traces: string[] | null;
  /** null = "Desglose no disponible", never "no ingredients" (constitution VI). */
  breakdown: OffIngredientPart[] | null;
  fetchedAtUtc: number;
}

/** One ingredient of a dish copy; keeps its catalog id even if renamed or deactivated (FR-017). */
export interface DishIngredient {
  /** null = added in this meal and not in the catalog yet: created when saved (US3.2). */
  ingredientId: string | null;
  name: string;
  barcode: string | null;
  amount: Amount | null;
  /** Only for a scanned ingredient with saved product data. */
  off: OffCopy | null;
}

/** The copy of a recipe that a meal keeps (contracts/storage.md, research R4). */
export interface DishSnapshot {
  recipeId: string;
  finalWeightG: number | null;
  /** Adjusted in this meal only (US3); never goes back to false. */
  modified: boolean;
  ingredients: DishIngredient[];
}

/** What the copy needs from a saved recipe. */
export interface RecipeForDish {
  id: string;
  finalWeightG: number | null;
  ingredients: {
    ingredientId: string;
    name: string;
    barcode: string | null;
    amount: Amount | null;
  }[];
}

/** Saved product data by barcode. */
export type OffDataByBarcode = Readonly<
  Record<string, { product: OffProduct; breakdown: OffIngredientPart[] | null }>
>;

/** Saved product data as a dish keeps it (FR-016). */
export function offCopyOf(product: OffProduct, breakdown: OffIngredientPart[] | null): OffCopy {
  return {
    ingredientsText: product.ingredientsText,
    allergens: product.allergens === null ? null : [...product.allergens],
    traces: product.traces === null ? null : [...product.traces],
    breakdown: breakdown === null ? null : breakdown.map((part) => ({ ...part })),
    fetchedAtUtc: product.fetchedAtUtc,
  };
}

/** FR-016: the recipe and its saved product data as they are now, copied. */
export function buildDishSnapshot(recipe: RecipeForDish, off: OffDataByBarcode): DishSnapshot {
  return {
    recipeId: recipe.id,
    finalWeightG: recipe.finalWeightG,
    modified: false,
    ingredients: recipe.ingredients.map((line) => {
      const data = line.barcode === null ? undefined : off[line.barcode];
      return {
        ingredientId: line.ingredientId,
        name: line.name,
        barcode: line.barcode,
        amount: line.amount === null ? null : { ...line.amount },
        off: data === undefined ? null : offCopyOf(data.product, data.breakdown),
      };
    }),
  };
}

/** US3: this meal's copy without the ingredient at `index`; at least one stays (US3.5). */
export function removeDishIngredient(dish: DishSnapshot, index: number): DishSnapshot {
  if (dish.ingredients.length <= 1) throw new DomainError('dish.lastIngredient');
  return {
    ...dish,
    modified: true,
    ingredients: dish.ingredients.filter((_, position) => position !== index),
  };
}

/** US3: this meal's copy with one more ingredient, last. The mark is never cleared (US3.4). */
export function addDishIngredient(dish: DishSnapshot, line: DishIngredient): DishSnapshot {
  return { ...dish, modified: true, ingredients: [...dish.ingredients, line] };
}
