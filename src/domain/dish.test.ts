import { buildDishSnapshot, type RecipeForDish } from './dish';
import type { OffIngredientPart } from './off-ingredients';
import type { OffProduct } from './off-product';

// Fictitious recipe and product (CLAUDE.md rule 7).
const TOMATO_CODE = '2000000000053';
const OTHER_CODE = '2000000000060';

const recipe: RecipeForDish = {
  id: 'recipe-1',
  finalWeightG: 900,
  ingredients: [
    {
      ingredientId: 'ing-1',
      name: 'Garbanzos',
      barcode: null,
      amount: { quantity: 250, unit: 'g' },
    },
    {
      ingredientId: 'ing-2',
      name: 'Tomate frito de prueba',
      barcode: TOMATO_CODE,
      amount: null,
    },
    { ingredientId: 'ing-3', name: 'Salsa sin datos', barcode: OTHER_CODE, amount: null },
  ],
};

const product: OffProduct = {
  barcode: TOMATO_CODE,
  productName: 'Tomate frito de prueba',
  productNameEs: null,
  brands: null,
  quantity: null,
  ingredientsText: 'Tomate, aceite, azúcar',
  allergens: [],
  traces: null,
  fetchedAtUtc: 1_700_000_000_000,
};

const parts: OffIngredientPart[] = [
  {
    position: 0,
    parentPosition: null,
    depth: 0,
    offId: 'en:tomato',
    text: 'Tomate',
    percentEstimate: 90,
    inTaxonomy: true,
  },
];

describe('buildDishSnapshot (FR-016, FR-017, contracts/storage.md DishSnapshot)', () => {
  it('copies the ingredients in order with their catalog id, amount and code', () => {
    const dish = buildDishSnapshot(recipe, {});
    expect(dish).toEqual({
      recipeId: 'recipe-1',
      finalWeightG: 900,
      modified: false,
      ingredients: [
        {
          ingredientId: 'ing-1',
          name: 'Garbanzos',
          barcode: null,
          amount: { quantity: 250, unit: 'g' },
          off: null,
        },
        {
          ingredientId: 'ing-2',
          name: 'Tomate frito de prueba',
          barcode: TOMATO_CODE,
          amount: null,
          off: null,
        },
        {
          ingredientId: 'ing-3',
          name: 'Salsa sin datos',
          barcode: OTHER_CODE,
          amount: null,
          off: null,
        },
      ],
    });
  });

  it('copies the saved Open Food Facts data of a scanned ingredient, with its breakdown', () => {
    const dish = buildDishSnapshot(recipe, { [TOMATO_CODE]: { product, breakdown: parts } });
    expect(dish.ingredients[1]?.off).toEqual({
      ingredientsText: 'Tomate, aceite, azúcar',
      allergens: [],
      traces: null,
      breakdown: parts,
      fetchedAtUtc: 1_700_000_000_000,
    });
    expect(dish.ingredients[2]?.off).toBeNull();
  });

  it('keeps "no breakdown" as null, never as an empty list', () => {
    const dish = buildDishSnapshot(recipe, { [TOMATO_CODE]: { product, breakdown: null } });
    expect(dish.ingredients[1]?.off?.breakdown).toBeNull();
  });

  it('is a copy: later changes to the recipe or the data do not reach it', () => {
    const source = structuredClone(recipe);
    const data = { [TOMATO_CODE]: { product: { ...product }, breakdown: [...parts] } };
    const dish = buildDishSnapshot(source, data);
    source.ingredients[0]!.name = 'Otro nombre';
    source.ingredients[0]!.amount!.quantity = 1;
    data[TOMATO_CODE].breakdown.push({ ...parts[0]!, position: 1 });
    expect(dish.ingredients[0]).toMatchObject({
      name: 'Garbanzos',
      amount: { quantity: 250, unit: 'g' },
    });
    expect(dish.ingredients[1]?.off?.breakdown).toHaveLength(1);
  });
});
