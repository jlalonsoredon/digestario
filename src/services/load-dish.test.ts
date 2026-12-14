import { stewWithProductRecipe } from '../../test/recipe-builders';
import { openTestDatabase, sequentialIds } from '../../test/test-database';
import { createIngredientRepository } from '../storage/repositories/ingredient-repository';
import { createOffProductRepository } from '../storage/repositories/off-product-repository';
import { createRecipeRepository } from '../storage/repositories/recipe-repository';
import { createLoadDish } from './load-dish';

const NOW = Date.parse('2026-12-14T12:00:00Z');
const TOMATO = '2000000000053';

// Fictitious recipe and product (CLAUDE.md rule 7).
async function setup() {
  const db = await openTestDatabase();
  const deps = { newId: sequentialIds(), now: () => NOW };
  const recipes = createRecipeRepository(db, {
    ...deps,
    ingredients: createIngredientRepository(db, deps),
  });
  const offProducts = createOffProductRepository(db, deps);
  return { recipes, offProducts, loadDish: createLoadDish({ recipes, offProducts }) };
}

const PRODUCT = {
  barcode: TOMATO,
  productName: 'Tomate frito de prueba',
  productNameEs: null,
  brands: null,
  quantity: null,
  ingredientsText: 'Tomate',
  allergens: null,
  traces: null,
};

describe('loadDish (spec 3, FR-016, research R4)', () => {
  it('copies the recipe with the saved product data and breakdown of its scanned ingredients', async () => {
    const { recipes, offProducts, loadDish } = await setup();
    await offProducts.save({ ...PRODUCT, breakdown: null });
    const recipe = await recipes.create(stewWithProductRecipe());
    const dish = await loadDish(recipe.id);
    expect(dish.recipeId).toBe(recipe.id);
    expect(dish.ingredients.map((line) => line.name)).toEqual([
      'Garbanzos',
      'Tomate frito de prueba',
    ]);
    expect(dish.ingredients[0]?.off).toBeNull();
    expect(dish.ingredients[1]?.off).toEqual({
      ingredientsText: 'Tomate',
      allergens: null,
      traces: null,
      breakdown: null,
      fetchedAtUtc: NOW,
    });
  });

  it('a scanned ingredient without saved product data has no Open Food Facts copy', async () => {
    const { recipes, loadDish } = await setup();
    const recipe = await recipes.create(stewWithProductRecipe());
    expect((await loadDish(recipe.id)).ingredients[1]?.off).toBeNull();
  });

  it('fails for an unknown recipe', async () => {
    const { loadDish } = await setup();
    await expect(loadDish('missing')).rejects.toThrow();
  });
});
