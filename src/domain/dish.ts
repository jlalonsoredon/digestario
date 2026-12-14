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
  ingredientId: string;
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

function copyOff(data: OffDataByBarcode[string]): OffCopy {
  return {
    ingredientsText: data.product.ingredientsText,
    allergens: data.product.allergens === null ? null : [...data.product.allergens],
    traces: data.product.traces === null ? null : [...data.product.traces],
    breakdown: data.breakdown === null ? null : data.breakdown.map((part) => ({ ...part })),
    fetchedAtUtc: data.product.fetchedAtUtc,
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
        off: data === undefined ? null : copyOff(data),
      };
    }),
  };
}
