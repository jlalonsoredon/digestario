import { addDishIngredient, buildDishSnapshot, removeDishIngredient } from '@/domain/dish';
import type { MealInput } from '@/domain/meal';
import type { SqlDriver } from '@/storage/sql-driver';

import {
  lentilsRecipe,
  scannedIngredient,
  stewWithProductRecipe,
  typedIngredient,
} from '../../../test/recipe-builders';
import { openTestDatabase, sequentialIds } from '../../../test/test-database';
import { createLoadDish } from '../../services/load-dish';
import { createBarcodeNameRepository } from './barcode-name-repository';
import { createIngredientRepository } from './ingredient-repository';
import { createMealRepository } from './meal-repository';
import { createOffProductRepository } from './off-product-repository';
import { createRecipeRepository } from './recipe-repository';

const NOW = Date.parse('2026-12-10T20:00:00Z');
const MADRID = { tz: 'Europe/Madrid', offsetMin: 60 };

// Fictitious records (CLAUDE.md rule 7).
function meal(iso: string, names: string[], overrides: Partial<MealInput> = {}): MealInput {
  return {
    eatenAt: { utc: Date.parse(iso), ...MADRID },
    mealType: null,
    items: names.map((name) => ({ name, portion: null })),
    notes: '',
    ...overrides,
  };
}

async function count(db: SqlDriver, table: string): Promise<number> {
  const row = await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
  return row?.n ?? -1;
}

describe('MealRepository', () => {
  it('creates a meal with its foods and lists it on its local day', async () => {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });

    const created = await repo.create(
      meal('2026-12-10T07:15:00Z', [], {
        mealType: 'breakfast',
        items: [
          { name: 'Café con leche', portion: 'normal' },
          { name: 'Tostada con aceite', portion: 'large' },
        ],
        notes: 'En casa',
      }),
    );

    expect(created).toEqual({
      id: 'id-1',
      eatenAt: { utc: Date.parse('2026-12-10T07:15:00Z'), ...MADRID },
      localDate: '2026-12-10',
      mealType: 'breakfast',
      notes: 'En casa',
      items: [
        { id: 'id-2', name: 'Café con leche', portion: 'normal' },
        { id: 'id-3', name: 'Tostada con aceite', portion: 'large' },
      ],
    });
    expect(await repo.listByLocalDate('2026-12-10')).toEqual([created]);
  });

  it('stores the normalized name and order of each food', async () => {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });
    await repo.create(meal('2026-12-10T13:00:00Z', ['Lentejas  CON chorizo', 'Agua']));

    const rows = await db.all<{ name_normalized: string; position: number }>(
      'SELECT name_normalized, position FROM meal_item ORDER BY position',
    );
    expect(rows).toEqual([
      { name_normalized: 'lentejas con chorizo', position: 0 },
      { name_normalized: 'agua', position: 1 },
    ]);
  });

  it('lists only the requested local day, ordered by time', async () => {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });
    await repo.create(meal('2026-12-10T13:00:00Z', ['Lentejas']));
    await repo.create(meal('2026-12-10T07:15:00Z', ['Tostada']));
    await repo.create(meal('2026-12-09T23:30:00Z', ['Infusión'])); // 00:30 local on the 10th
    await repo.create(meal('2026-12-09T19:00:00Z', ['Sopa'])); // the 9th

    const names = (await repo.listByLocalDate('2026-12-10')).map((m) => m.items[0]?.name);
    expect(names).toEqual(['Infusión', 'Tostada', 'Lentejas']);
  });

  it('validates before saving and stores nothing when invalid', async () => {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });

    await expect(repo.create(meal('2026-12-10T07:00:00Z', []))).rejects.toMatchObject({
      code: 'meal.noItems',
    });
    await expect(repo.create(meal('2026-12-10T21:00:00Z', ['Pan']))).rejects.toMatchObject({
      code: 'time.inFuture',
    });
    expect(await count(db, 'meal')).toBe(0);
  });

  it('saves a meal and its foods all together or not at all', async () => {
    const db = await openTestDatabase();
    const ids = ['meal-a', 'item-a', 'item-a']; // the repeated id makes the second food fail
    const repo = createMealRepository(db, { newId: () => ids.shift() ?? 'x', now: () => NOW });

    await expect(repo.create(meal('2026-12-10T07:00:00Z', ['Pan', 'Queso']))).rejects.toThrow();
    expect(await count(db, 'meal')).toBe(0);
    expect(await count(db, 'meal_item')).toBe(0);
  });
});

describe('MealRepository editing (FR-024 to FR-026)', () => {
  async function setup() {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });
    return { db, repo };
  }

  it('reads one meal by id', async () => {
    const { repo } = await setup();
    const created = await repo.create(meal('2026-12-10T07:15:00Z', ['Pan', 'Tomate']));
    expect(await repo.get(created.id)).toEqual(created);
    expect(await repo.get('missing')).toBeNull();
  });

  it('updates the meal and replaces its foods', async () => {
    const { db, repo } = await setup();
    const created = await repo.create(meal('2026-12-10T07:15:00Z', ['Pan', 'Tomate']));

    const updated = await repo.update(
      created.id,
      meal('2026-12-10T07:15:00Z', [], {
        mealType: 'breakfast',
        items: [
          { name: 'Pan', portion: 'large' },
          { name: 'Aceite', portion: null },
          { name: 'Zumo de naranja', portion: 'small' },
        ],
      }),
    );

    expect(updated.mealType).toBe('breakfast');
    expect(updated.items.map((item) => [item.name, item.portion])).toEqual([
      ['Pan', 'large'],
      ['Aceite', null],
      ['Zumo de naranja', 'small'],
    ]);
    expect(await repo.get(created.id)).toEqual(updated);
    expect(await count(db, 'meal_item')).toBe(3);
  });

  it('never leaves a meal without foods', async () => {
    const { db, repo } = await setup();
    const created = await repo.create(meal('2026-12-10T07:15:00Z', ['Pan']));
    await expect(repo.update(created.id, meal('2026-12-10T07:15:00Z', []))).rejects.toMatchObject({
      code: 'meal.noItems',
    });
    expect(await count(db, 'meal_item')).toBe(1);
  });

  it('moves the meal to its new local day when the time changes (scenario 6)', async () => {
    const { repo } = await setup();
    const created = await repo.create(meal('2026-12-10T07:15:00Z', ['Pan']));
    await repo.update(created.id, meal('2026-12-08T19:00:00Z', ['Pan']));
    expect(await repo.listByLocalDate('2026-12-10')).toEqual([]);
    expect((await repo.listByLocalDate('2026-12-08')).map((m) => m.id)).toEqual([created.id]);
  });

  it('deletes a meal and its foods for good', async () => {
    const { db, repo } = await setup();
    const created = await repo.create(meal('2026-12-10T07:15:00Z', ['Pan', 'Tomate']));
    await repo.delete(created.id);
    expect(await repo.get(created.id)).toBeNull();
    expect(await count(db, 'meal')).toBe(0);
    expect(await count(db, 'meal_item')).toBe(0);
  });

  it('forgets a hidden suggestion once no record uses it (FR-011)', async () => {
    const { db, repo } = await setup();
    const first = await repo.create(meal('2026-12-09T07:15:00Z', ['Yogurr']));
    const second = await repo.create(meal('2026-12-10T07:15:00Z', ['yogurr', 'Pan']));
    await db.run(
      "INSERT INTO hidden_food_suggestion (name_normalized, hidden_at_utc) VALUES ('yogurr', 0)",
    );

    await repo.delete(first.id);
    expect(await count(db, 'hidden_food_suggestion')).toBe(1); // still used by the second meal

    await repo.update(second.id, meal('2026-12-10T07:15:00Z', ['Yogur', 'Pan']));
    expect(await count(db, 'hidden_food_suggestion')).toBe(0);
  });
});

describe('MealRepository · barcodes (spec 2, FR-013, FR-014)', () => {
  // Fictitious codes in the GS1 internal range 200-299.
  const CODE = '2000000000015';
  const OTHER = '2000000000022';

  async function barcodeSetup() {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });
    const offProducts = createOffProductRepository(db, { now: () => NOW });
    const barcodeNames = createBarcodeNameRepository(db);
    return { db, repo, offProducts, barcodeNames };
  }

  function offProduct(barcode: string, productName: string | null) {
    return {
      barcode,
      productName,
      productNameEs: null,
      brands: null,
      quantity: null,
      ingredientsText: null,
      allergens: null,
      traces: null,
    };
  }

  function scanned(name: string, barcode: string): MealInput {
    return meal('2026-12-10T13:00:00Z', [], {
      items: [
        { name, portion: 'normal', barcode },
        { name: 'Agua', portion: null },
      ],
    });
  }

  it('stores and returns the code of a scanned food, and none for a typed one', async () => {
    const { repo } = await barcodeSetup();
    const created = await repo.create(scanned('Galletas', CODE));
    expect(created.items.map((item) => item.barcode)).toEqual([CODE, undefined]);
    expect(await repo.get(created.id)).toEqual(created);
    expect(await repo.listByLocalDate('2026-12-10')).toEqual([created]);
  });

  it('keeps or changes the code when the meal is edited', async () => {
    const { repo } = await barcodeSetup();
    const created = await repo.create(scanned('Galletas', CODE));
    const updated = await repo.update(created.id, scanned('Galletas', OTHER));
    expect(updated.items[0]?.barcode).toBe(OTHER);
    expect(await repo.get(created.id)).toEqual(updated);
  });

  it('rejects a code that is not a valid normalized barcode and stores nothing', async () => {
    const { db, repo } = await barcodeSetup();
    await expect(repo.create(scanned('Galletas', '2000000000016'))).rejects.toMatchObject({
      code: 'barcode.invalid',
    });
    await expect(repo.create(scanned('Galletas', '200000000011'))).rejects.toMatchObject({
      code: 'barcode.invalid',
    });
    expect(await count(db, 'meal')).toBe(0);
    expect(await count(db, 'barcode_name')).toBe(0);
  });

  it('remembers my name when there is no Open Food Facts product', async () => {
    const { repo, barcodeNames } = await barcodeSetup();
    await repo.create(scanned('Galletas de prueba', CODE));
    expect(await barcodeNames.get(CODE)).toBe('Galletas de prueba');
  });

  it('remembers no name when it matches the Open Food Facts one', async () => {
    const { db, repo, offProducts } = await barcodeSetup();
    await offProducts.save(offProduct(CODE, 'Galletas María'));
    await repo.create(scanned('galletas  MARÍA', CODE));
    expect(await count(db, 'barcode_name')).toBe(0);
  });

  it('remembers my name when it differs, and the last one wins', async () => {
    const { repo, offProducts, barcodeNames } = await barcodeSetup();
    await offProducts.save(offProduct(CODE, 'Galletas María'));
    await repo.create(scanned('Mis galletas', CODE));
    expect(await barcodeNames.get(CODE)).toBe('Mis galletas');
    const second = await repo.create(scanned('Galletas María', CODE));
    expect(await barcodeNames.get(CODE)).toBe('Galletas María'); // already had a name of mine
    await repo.update(second.id, scanned('Galletas del desayuno', CODE));
    expect(await barcodeNames.get(CODE)).toBe('Galletas del desayuno');
  });

  it('saves the name rule with the meal: nothing is remembered if the meal fails', async () => {
    const { db, repo } = await barcodeSetup();
    const input = scanned('Galletas', CODE);
    await expect(
      repo.create({ ...input, eatenAt: { ...input.eatenAt, utc: NOW + 3_600_000 } }),
    ).rejects.toBeDefined();
    expect(await count(db, 'barcode_name')).toBe(0);
  });

  it('keeps the saved meal unchanged when the product or my name change later', async () => {
    const { db, repo, offProducts } = await barcodeSetup();
    const created = await repo.create(scanned('Galletas', CODE));
    await offProducts.save(offProduct(CODE, 'Otro nombre'));
    await db.run("UPDATE barcode_name SET name = 'Cambiado' WHERE barcode = ?", [CODE]);
    expect(await repo.get(created.id)).toEqual(created);
  });
});

describe('MealRepository · recipe dishes (spec 3, FR-016, FR-017, SC-003, research R4, R10)', () => {
  const TOMATO = '2000000000053';
  const WHEN = '2026-12-10T13:00:00Z';

  async function dishSetup() {
    const db = await openTestDatabase();
    const deps = { newId: sequentialIds(), now: () => NOW };
    const ingredients = createIngredientRepository(db, deps);
    const recipes = createRecipeRepository(db, { ...deps, ingredients });
    const offProducts = createOffProductRepository(db, deps);
    await offProducts.save({
      barcode: TOMATO,
      productName: 'Tomate frito de prueba',
      productNameEs: null,
      brands: null,
      quantity: null,
      ingredientsText: 'Tomate, aceite',
      allergens: [],
      traces: null,
      breakdown: [
        {
          position: 0,
          parentPosition: null,
          depth: 0,
          offId: 'en:tomato',
          text: 'Tomate',
          percentEstimate: 90,
          inTaxonomy: true,
        },
        {
          position: 1,
          parentPosition: null,
          depth: 0,
          offId: null,
          text: 'aceite',
          percentEstimate: null,
          inTaxonomy: null,
        },
      ],
    });
    const recipe = await recipes.create(
      stewWithProductRecipe({
        finalWeightG: 800,
        ingredients: [
          typedIngredient('Garbanzos', 250),
          scannedIngredient('Tomate frito de prueba', TOMATO),
        ],
      }),
    );
    const saved = (await recipes.get(recipe.id))!;
    const dish = buildDishSnapshot(saved, {
      [TOMATO]: {
        product: (await offProducts.get(TOMATO))!,
        breakdown: (await offProducts.getBreakdown(TOMATO))!.parts,
      },
    });
    const repo = createMealRepository(db, deps);
    const dishMeal = (overrides: Partial<MealInput> = {}): MealInput =>
      meal(WHEN, [], {
        items: [
          { name: 'Guiso de prueba', portion: 'normal', dish },
          { name: 'Pan', portion: null },
        ],
        ...overrides,
      });
    return { db, repo, recipes, recipe, dish, dishMeal };
  }

  it('an adjusted dish keeps its copy and mark; the recipe does not change (US3.1-US3.3)', async () => {
    const { db, repo, recipes, recipe, dish, dishMeal } = await dishSetup();
    const adjusted = addDishIngredient(removeDishIngredient(dish, 0), {
      ingredientId: null,
      name: 'Chorizo de prueba',
      barcode: null,
      amount: null,
      off: null,
    });
    const created = await repo.create(
      dishMeal({ items: [{ name: 'Guiso de prueba', portion: 'normal', dish: adjusted }] }),
    );
    const saved = created.items[0]!;
    expect(saved.recipe).toEqual({ modified: true, active: true });
    expect(saved.dish?.modified).toBe(true);
    expect(saved.dish?.ingredients.map((line) => line.name)).toEqual([
      'Tomate frito de prueba',
      'Chorizo de prueba',
    ]);
    // The new ingredient is now in the catalog (FR-007, Assumptions) and the copy points to it.
    const chorizo = await db.get<{ id: string }>(
      "SELECT id FROM ingredient WHERE name = 'Chorizo de prueba'",
    );
    expect(saved.dish?.ingredients[1]?.ingredientId).toBe(chorizo?.id);
    expect((await recipes.get(recipe.id))?.ingredients.map((line) => line.name)).toEqual([
      'Garbanzos',
      'Tomate frito de prueba',
    ]);
    const [listed] = await repo.listByLocalDate('2026-12-10');
    expect(listed?.items[0]?.recipe).toEqual({ modified: true, active: true });
  });

  it('an added ingredient with a name already in the catalog reuses it', async () => {
    const { db, repo, dish, dishMeal } = await dishSetup();
    const adjusted = addDishIngredient(dish, {
      ingredientId: null,
      name: 'garbanzos',
      barcode: null,
      amount: null,
      off: null,
    });
    await repo.create(dishMeal({ items: [{ name: 'Guiso', portion: null, dish: adjusted }] }));
    expect(await count(db, 'ingredient')).toBe(2);
  });

  it('stores the dish copy and reads it back with get', async () => {
    const { repo, dish, dishMeal } = await dishSetup();
    const created = await repo.create(dishMeal());
    expect(created.items[0]).toMatchObject({
      name: 'Guiso de prueba',
      dish,
      recipe: { modified: false, active: true },
    });
    expect(created.items[1]).not.toHaveProperty('dish');
    expect(await repo.get(created.id)).toEqual(created);
  });

  it('writes the link, the final weight and every copy row', async () => {
    const { db, repo, recipe, dishMeal } = await dishSetup();
    await repo.create(dishMeal());
    expect(
      await db.all(
        'SELECT recipe_id, recipe_final_weight_g, modified FROM meal_item ORDER BY position',
      ),
    ).toEqual([
      { recipe_id: recipe.id, recipe_final_weight_g: 800, modified: 0 },
      { recipe_id: null, recipe_final_weight_g: null, modified: 0 },
    ]);
    expect(
      await db.all(
        'SELECT position, name, barcode, quantity, unit FROM meal_item_ingredient ORDER BY position',
      ),
    ).toEqual([
      { position: 0, name: 'Garbanzos', barcode: null, quantity: 250, unit: 'g' },
      { position: 1, name: 'Tomate frito de prueba', barcode: TOMATO, quantity: null, unit: null },
    ]);
    expect(
      await db.all(
        'SELECT ingredients_text, allergens_tags, traces_tags, breakdown_available FROM meal_item_ingredient_off',
      ),
    ).toEqual([
      {
        ingredients_text: 'Tomate, aceite',
        allergens_tags: '[]',
        traces_tags: null,
        breakdown_available: 1,
      },
    ]);
    expect(await count(db, 'meal_item_ingredient_off_part')).toBe(2);
  });

  it('keeps "no breakdown" apart from an empty breakdown', async () => {
    const { db, repo, dish, dishMeal } = await dishSetup();
    const without = {
      ...dish,
      ingredients: dish.ingredients.map((line) =>
        line.off === null ? line : { ...line, off: { ...line.off, breakdown: null } },
      ),
    };
    const created = await repo.create(
      dishMeal({ items: [{ name: 'Guiso de prueba', portion: null, dish: without }] }),
    );
    expect(await db.get('SELECT breakdown_available FROM meal_item_ingredient_off')).toEqual({
      breakdown_available: 0,
    });
    expect((await repo.get(created.id))?.items[0]?.dish).toEqual(without);
  });

  it('editing the recipe later does not change the meal (SC-003)', async () => {
    const { repo, recipes, recipe, dish, dishMeal } = await dishSetup();
    const created = await repo.create(dishMeal());
    await recipes.update(recipe.id, lentilsRecipe({ name: 'Guiso cambiado' }));
    expect((await repo.get(created.id))?.items[0]?.dish).toEqual(dish);
  });

  it('an update with the same dish (other time or portion) keeps the copy', async () => {
    const { repo, recipes, recipe, dish, dishMeal } = await dishSetup();
    const created = await repo.create(dishMeal());
    await recipes.update(recipe.id, lentilsRecipe({ name: 'Guiso cambiado' }));
    const updated = await repo.update(
      created.id,
      meal('2026-12-10T14:00:00Z', [], {
        items: [{ name: 'Guiso de prueba', portion: 'large', dish }],
      }),
    );
    expect(updated.items[0]).toMatchObject({ portion: 'large', dish });
    expect(await repo.get(created.id)).toEqual(updated);
  });

  it('a food that loses its dish is stored loose, without copy rows', async () => {
    const { db, repo, dishMeal } = await dishSetup();
    const created = await repo.create(dishMeal());
    await repo.update(
      created.id,
      meal(WHEN, [], { items: [{ name: 'Guiso de prueba', portion: 'normal' }] }),
    );
    expect((await repo.get(created.id))?.items[0]).not.toHaveProperty('dish');
    expect(await count(db, 'meal_item_ingredient')).toBe(0);
    expect(await count(db, 'meal_item_ingredient_off')).toBe(0);
    expect(await count(db, 'meal_item_ingredient_off_part')).toBe(0);
  });

  it('the same recipe twice in one meal has two copies', async () => {
    const { db, repo, dish } = await dishSetup();
    await repo.create(
      meal(WHEN, [], {
        items: [
          { name: 'Guiso de prueba', portion: 'small', dish },
          { name: 'Guiso de prueba', portion: 'small', dish },
        ],
      }),
    );
    expect(await count(db, 'meal_item_ingredient')).toBe(4);
  });

  it('lists the day with the recipe mark and without the ingredients (R10)', async () => {
    const { repo, dishMeal } = await dishSetup();
    const created = await repo.create(dishMeal());
    const [listed] = await repo.listByLocalDate('2026-12-10');
    expect(listed?.items[0]).toEqual({
      id: created.items[0]!.id,
      name: 'Guiso de prueba',
      portion: 'normal',
      recipe: { modified: false, active: true },
    });
    expect(listed?.items[1]).toEqual({ id: created.items[1]!.id, name: 'Pan', portion: null });
  });

  it('marks a dish whose recipe was deactivated as not active', async () => {
    const { db, repo, recipe, dishMeal } = await dishSetup();
    const created = await repo.create(dishMeal());
    await db.run('UPDATE recipe SET archived_at_utc = ? WHERE id = ?', [NOW, recipe.id]);
    expect((await repo.get(created.id))?.items[0]?.recipe).toEqual({
      modified: false,
      active: false,
    });
  });
});

describe('MealRepository · names of codes used as ingredients (spec 3, FR-009, research R6)', () => {
  const TOMATO = '2000000000053';

  it('saving a meal that changes my name for a code also renames its ingredient', async () => {
    const db = await openTestDatabase();
    const deps = { newId: sequentialIds(), now: () => NOW };
    const ingredients = createIngredientRepository(db, deps);
    const recipes = createRecipeRepository(db, { ...deps, ingredients });
    const recipe = await recipes.create(
      stewWithProductRecipe({ ingredients: [scannedIngredient('Tomate frito de prueba', TOMATO)] }),
    );
    const repo = createMealRepository(db, deps);
    await repo.create(
      meal('2026-12-10T13:00:00Z', [], {
        items: [{ name: 'Mi tomate de bote', portion: null, barcode: TOMATO }],
      }),
    );
    expect((await recipes.get(recipe.id))?.ingredients[0]?.name).toBe('Mi tomate de bote');
  });

  it('the same code in two recipes is one catalog ingredient (US4.7)', async () => {
    const db = await openTestDatabase();
    const deps = { newId: sequentialIds(), now: () => NOW };
    const recipes = createRecipeRepository(db, {
      ...deps,
      ingredients: createIngredientRepository(db, deps),
    });
    const first = await recipes.create(
      stewWithProductRecipe({ ingredients: [scannedIngredient('Tomate frito', TOMATO)] }),
    );
    const second = await recipes.create(
      lentilsRecipe({ ingredients: [scannedIngredient('Otro nombre', TOMATO)] }),
    );
    expect(await count(db, 'ingredient')).toBe(1);
    expect((await recipes.get(first.id))?.ingredients[0]?.ingredientId).toBe(
      (await recipes.get(second.id))?.ingredients[0]?.ingredientId,
    );
  });
});

describe('MealRepository · breakdown obtained later (spec 3, US4.8, FR-028)', () => {
  const TOMATO = '2000000000053';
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
  const PARTS = [
    {
      position: 0,
      parentPosition: null,
      depth: 0,
      offId: 'en:tomato',
      text: 'Tomate',
      percentEstimate: null,
      inTaxonomy: true,
    },
  ];

  it('a saved meal keeps "no breakdown"; the next meal copies the new one', async () => {
    const db = await openTestDatabase();
    const deps = { newId: sequentialIds(), now: () => NOW };
    const recipes = createRecipeRepository(db, {
      ...deps,
      ingredients: createIngredientRepository(db, deps),
    });
    const offProducts = createOffProductRepository(db, deps);
    const loadDish = createLoadDish({ recipes, offProducts });
    const repo = createMealRepository(db, deps);
    await offProducts.save(PRODUCT); // saved by spec 2: never asked for its breakdown
    const recipe = await recipes.create(
      stewWithProductRecipe({ ingredients: [scannedIngredient('Tomate frito', TOMATO)] }),
    );
    const noteDish = async (iso: string) =>
      repo.create(
        meal(iso, [], {
          items: [{ name: 'Guiso de prueba', portion: null, dish: await loadDish(recipe.id) }],
        }),
      );

    const before = await noteDish('2026-12-10T13:00:00Z');
    await offProducts.save({ ...PRODUCT, breakdown: PARTS }); // "Volver a consultar" later
    const after = await noteDish('2026-12-10T19:00:00Z');

    const offOf = async (id: string) => (await repo.get(id))?.items[0]?.dish?.ingredients[0]?.off;
    expect((await offOf(before.id))?.breakdown).toBeNull();
    expect((await offOf(after.id))?.breakdown).toEqual(PARTS);
  });
});
