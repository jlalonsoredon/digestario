import {
  addDishIngredient,
  buildDishSnapshot,
  type DishIngredient,
  offCopyOf,
  type RecipeForDish,
  removeDishIngredient,
} from './dish';
import { DomainError } from './errors';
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

describe('removeDishIngredient / addDishIngredient (US3, data-model.md meal_item.modified)', () => {
  const dish = () => buildDishSnapshot(recipe, {});
  const chorizo: DishIngredient = {
    ingredientId: null,
    name: 'Chorizo de prueba',
    barcode: null,
    amount: null,
    off: null,
  };

  it('removing one returns a modified copy without it and leaves the original as it was', () => {
    const original = dish();
    const adjusted = removeDishIngredient(original, 0);
    expect(adjusted.modified).toBe(true);
    expect(adjusted.ingredients.map((line) => line.name)).toEqual([
      'Tomate frito de prueba',
      'Salsa sin datos',
    ]);
    expect(original.modified).toBe(false);
    expect(original.ingredients).toHaveLength(3);
  });

  it('adding one puts it last, as a new catalog ingredient when it has no id (US3.2)', () => {
    const adjusted = addDishIngredient(dish(), chorizo);
    expect(adjusted.modified).toBe(true);
    expect(adjusted.ingredients.at(-1)).toEqual(chorizo);
    expect(adjusted.ingredients).toHaveLength(4);
  });

  it('never removes the last ingredient (US3.5)', () => {
    let adjusted = removeDishIngredient(dish(), 0);
    adjusted = removeDishIngredient(adjusted, 0);
    expect(() => removeDishIngredient(adjusted, 0)).toThrow(new DomainError('dish.lastIngredient'));
  });

  it('leaving it as the recipe was keeps the mark: touching is recorded, not compared (US3.4)', () => {
    const original = dish();
    const removed = removeDishIngredient(original, 2);
    const back = addDishIngredient(removed, original.ingredients[2]!);
    expect(back.ingredients).toEqual(original.ingredients);
    expect(back.modified).toBe(true);
  });
});

describe('offCopyOf (a product added to a dish, FR-016)', () => {
  it('copies the saved product data with its breakdown, or "not available"', () => {
    expect(offCopyOf(product, parts)).toEqual({
      ingredientsText: 'Tomate, aceite, azúcar',
      allergens: [],
      traces: null,
      breakdown: parts,
      fetchedAtUtc: product.fetchedAtUtc,
    });
    expect(offCopyOf(product, null).breakdown).toBeNull();
  });
});
