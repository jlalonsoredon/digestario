import { buildDishSnapshot, type DishSnapshot, type OffDataByBarcode } from '@/domain/dish';
import type { OffProductRepository } from '@/storage/repositories/off-product-repository';
import type { RecipeRepository } from '@/storage/repositories/recipe-repository';

/**
 * Spec 3, research R4: the copy of a recipe for a dish, built when the recipe is picked in the
 * meal form, with the product data saved at that moment. No network access.
 */
export function createLoadDish(deps: {
  recipes: Pick<RecipeRepository, 'get'>;
  offProducts: Pick<OffProductRepository, 'get' | 'getBreakdown'>;
}): (recipeId: string) => Promise<DishSnapshot> {
  return async (recipeId) => {
    const recipe = await deps.recipes.get(recipeId);
    if (recipe === null) throw new Error('Recipe not found');
    const off: Record<string, OffDataByBarcode[string]> = {};
    for (const line of recipe.ingredients) {
      if (line.barcode === null || line.barcode in off) continue;
      const product = await deps.offProducts.get(line.barcode);
      if (product === null) continue;
      const saved = await deps.offProducts.getBreakdown(line.barcode);
      off[line.barcode] = { product, breakdown: saved?.parts ?? null };
    }
    return buildDishSnapshot(recipe, off);
  };
}
