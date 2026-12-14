import { buildDishSnapshot } from '@/domain/dish';
import { DomainError } from '@/domain/errors';
import type { RecipeInput } from '@/domain/recipe';

import {
  existingIngredient,
  lentilsRecipe,
  scannedIngredient,
  typedIngredient,
} from '../../../test/recipe-builders';
import { openTestDatabase, sequentialIds } from '../../../test/test-database';
import type { SqlDriver } from '../sql-driver';
import { createIngredientRepository } from './ingredient-repository';
import { createMealRepository } from './meal-repository';
import { createRecipeRepository } from './recipe-repository';
import { createSuggestionRepository } from './suggestion-repository';

const NOW = Date.parse('2026-12-14T12:00:00Z');
const TOMATO_CODE = '2000000000053';

// Fictitious recipes (CLAUDE.md rule 7).
async function setup() {
  const db = await openTestDatabase();
  const deps = { newId: sequentialIds('r'), now: () => NOW };
  const ingredients = createIngredientRepository(db, deps);
  const recipes = createRecipeRepository(db, { ...deps, ingredients });
  return { db, recipes };
}

async function lines(db: SqlDriver, recipeId: string) {
  return db.all<{
    position: number;
    name: string;
    quantity: number | null;
    unit: string | null;
  }>(
    `SELECT ri.position, i.name, ri.quantity, ri.unit
     FROM recipe_ingredient ri JOIN ingredient i ON i.id = ri.ingredient_id
     WHERE ri.recipe_id = ? ORDER BY ri.position`,
    [recipeId],
  );
}

async function expectDomainError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(DomainError);
  await expect(promise).rejects.toMatchObject({ code });
}

describe('RecipeRepository.create (FR-002 to FR-007, contracts/storage.md)', () => {
  it('stores the recipe and its ingredients in order, without gaps, with amounts', async () => {
    const { db, recipes } = await setup();
    const recipe = await recipes.create(lentilsRecipe());

    expect(recipe.name).toBe('Lentejas de prueba');
    expect(await lines(db, recipe.id)).toEqual([
      { position: 0, name: 'Lentejas', quantity: 200, unit: 'g' },
      { position: 1, name: 'Cebolla', quantity: 1, unit: 'unit' },
      { position: 2, name: 'Ajo', quantity: null, unit: null },
    ]);
  });

  it('adds new ingredients to the catalog and reuses existing ones (FR-007)', async () => {
    const { db, recipes } = await setup();
    await recipes.create(lentilsRecipe());
    await recipes.create(
      lentilsRecipe({ name: 'Crema de prueba', ingredients: [typedIngredient('cebolla', 2)] }),
    );
    const catalog = await db.all<{ name: string }>('SELECT name FROM ingredient ORDER BY name');
    expect(catalog.map((row) => row.name)).toEqual(['Ajo', 'Cebolla', 'Lentejas']);
  });

  it('allows the same ingredient twice in one recipe', async () => {
    const { db, recipes } = await setup();
    const recipe = await recipes.create(
      lentilsRecipe({ ingredients: [typedIngredient('Sal', 2), typedIngredient('Sal', 1)] }),
    );
    expect((await lines(db, recipe.id)).map((line) => line.name)).toEqual(['Sal', 'Sal']);
  });

  it('keeps a scanned ingredient with its barcode', async () => {
    const { recipes } = await setup();
    const recipe = await recipes.create(
      lentilsRecipe({ ingredients: [scannedIngredient('Tomate frito de prueba', TOMATO_CODE)] }),
    );
    const read = await recipes.get(recipe.id);
    expect(read?.ingredients[0]).toMatchObject({
      name: 'Tomate frito de prueba',
      barcode: TOMATO_CODE,
    });
  });

  it('rejects a name already used by an active recipe, ignoring case, accents and spaces', async () => {
    const { db, recipes } = await setup();
    await recipes.create(lentilsRecipe({ name: 'Lentejas de prueba' }));
    await expectDomainError(
      recipes.create(lentilsRecipe({ name: '  LÉNTEJAS   de prueba ' })),
      'recipe.nameTaken',
    );
    const count = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recipe');
    expect(count?.n).toBe(1);
  });

  it('validates the input and stores nothing when it is not valid', async () => {
    const { db, recipes } = await setup();
    await expectDomainError(
      recipes.create(lentilsRecipe({ ingredients: [] })),
      'recipe.noIngredients',
    );
    await expectDomainError(recipes.create(lentilsRecipe({ name: ' ' })), 'recipe.nameEmpty');
    const count = await db.get<{ n: number }>(
      'SELECT (SELECT COUNT(*) FROM recipe) + (SELECT COUNT(*) FROM ingredient) AS n',
    );
    expect(count?.n).toBe(0);
  });
});

describe('RecipeRepository.get', () => {
  it('returns the recipe with its ingredients in order and their current catalog names', async () => {
    const { db, recipes } = await setup();
    const recipe = await recipes.create(lentilsRecipe());
    await db.run("UPDATE ingredient SET name = 'Cebolla morada' WHERE name = 'Cebolla'");

    expect(await recipes.get(recipe.id)).toEqual({
      id: recipe.id,
      name: 'Lentejas de prueba',
      finalWeightG: 900,
      notes: 'Notas ficticias',
      archived: false,
      ingredients: [
        {
          ingredientId: expect.any(String),
          name: 'Lentejas',
          barcode: null,
          amount: { quantity: 200, unit: 'g' },
          archived: false,
        },
        {
          ingredientId: expect.any(String),
          name: 'Cebolla morada',
          barcode: null,
          amount: { quantity: 1, unit: 'unit' },
          archived: false,
        },
        {
          ingredientId: expect.any(String),
          name: 'Ajo',
          barcode: null,
          amount: null,
          archived: false,
        },
      ],
    });
  });

  it('returns null for an unknown id', async () => {
    const { recipes } = await setup();
    expect(await recipes.get('missing')).toBeNull();
  });

  it('turns empty notes and no final weight into null', async () => {
    const { recipes } = await setup();
    const recipe = await recipes.create(lentilsRecipe({ notes: '  ', finalWeightG: null }));
    expect(await recipes.get(recipe.id)).toMatchObject({ notes: null, finalWeightG: null });
  });
});

describe('RecipeRepository.update (FR-005)', () => {
  it('replaces the ingredients and their order', async () => {
    const { db, recipes } = await setup();
    const recipe = await recipes.create(lentilsRecipe());
    const before = (await recipes.get(recipe.id))!;
    const garlic = before.ingredients[2]!.ingredientId;

    const input: RecipeInput = lentilsRecipe({
      name: 'Lentejas con arroz',
      ingredients: [existingIngredient(garlic, 5), typedIngredient('Arroz', 100)],
      finalWeightG: null,
      notes: '',
    });
    await recipes.update(recipe.id, input);

    expect(await lines(db, recipe.id)).toEqual([
      { position: 0, name: 'Ajo', quantity: 5, unit: 'g' },
      { position: 1, name: 'Arroz', quantity: 100, unit: 'g' },
    ]);
    expect(await recipes.get(recipe.id)).toMatchObject({
      name: 'Lentejas con arroz',
      finalWeightG: null,
      notes: null,
    });
  });

  it('keeps its own name and rejects the name of another active recipe', async () => {
    const { recipes } = await setup();
    const lentils = await recipes.create(lentilsRecipe());
    await recipes.create(lentilsRecipe({ name: 'Crema de prueba' }));

    await recipes.update(lentils.id, lentilsRecipe({ notes: 'Otras notas' }));
    await expectDomainError(
      recipes.update(lentils.id, lentilsRecipe({ name: 'crema de prueba' })),
      'recipe.nameTaken',
    );
    expect((await recipes.get(lentils.id))?.name).toBe('Lentejas de prueba');
  });
});

describe('RecipeRepository.listActive', () => {
  it('lists active recipes by normalized name', async () => {
    const { db, recipes } = await setup();
    await recipes.create(lentilsRecipe({ name: 'Sopa de prueba' }));
    await recipes.create(lentilsRecipe({ name: 'Macarrones de prueba' }));
    await recipes.create(lentilsRecipe({ name: 'arroz de prueba' }));
    const archived = await recipes.create(lentilsRecipe({ name: 'Bizcocho de prueba' }));
    await db.run('UPDATE recipe SET archived_at_utc = ? WHERE id = ?', [NOW, archived.id]);

    expect((await recipes.listActive()).map((recipe) => recipe.name)).toEqual([
      'arroz de prueba',
      'Macarrones de prueba',
      'Sopa de prueba',
    ]);
  });
});

describe('RecipeRepository · deactivate, reactivate and delete (FR-011 to FR-013, US5)', () => {
  async function withMeal() {
    const { db, recipes } = await setup();
    const used = await recipes.create(lentilsRecipe());
    const unused = await recipes.create(lentilsRecipe({ name: 'Crema de prueba' }));
    const meals = createMealRepository(db, { newId: sequentialIds('m'), now: () => NOW });
    const meal = await meals.create({
      eatenAt: { utc: NOW - 3_600_000, tz: 'Europe/Madrid', offsetMin: 60 },
      mealType: 'lunch',
      items: [{ name: used.name, portion: 'normal', dish: buildDishSnapshot(used, {}) }],
      notes: '',
    });
    return { db, recipes, meals, meal, used, unused };
  }

  it('"Desactivar" takes it out of the list and the meal suggestions; meals keep it (US5.1)', async () => {
    const { db, recipes, meals, meal, used } = await withMeal();
    await recipes.archive(used.id);
    expect((await recipes.listActive()).map((recipe) => recipe.name)).toEqual(['Crema de prueba']);
    expect(await recipes.listArchived()).toEqual([{ id: used.id, name: 'Lentejas de prueba' }]);
    const found = await createSuggestionRepository(db).searchForMeal('lentejas', 5);
    expect(found).not.toContainEqual(expect.objectContaining({ kind: 'recipe' }));
    const after = await meals.get(meal.id);
    expect(after?.items[0]?.dish).toEqual(meal.items[0]?.dish);
    expect(after?.items[0]?.recipe).toEqual({ modified: false, active: false });
    expect((await recipes.get(used.id))?.archived).toBe(true);
  });

  it('"Reactivar" brings it back (US5.3)', async () => {
    const { recipes, used } = await withMeal();
    await recipes.archive(used.id);
    await recipes.reactivate(used.id);
    expect((await recipes.listActive()).map((recipe) => recipe.name)).toContain(
      'Lentejas de prueba',
    );
    expect(await recipes.listArchived()).toEqual([]);
  });

  it('a name taken meanwhile needs a new one to reactivate (US5.4, FR-012)', async () => {
    const { recipes, used } = await withMeal();
    await recipes.archive(used.id);
    await recipes.create(lentilsRecipe({ name: 'LENTEJAS de prueba' }));
    await expectDomainError(recipes.reactivate(used.id), 'recipe.nameTaken');
    await expectDomainError(
      recipes.reactivate(used.id, ' lentejas  DE prueba '),
      'recipe.nameTaken',
    );
    await expectDomainError(recipes.reactivate(used.id, '  '), 'recipe.nameEmpty');
    await recipes.reactivate(used.id, 'Lentejas de antes');
    expect((await recipes.get(used.id))?.name).toBe('Lentejas de antes');
    expect((await recipes.get(used.id))?.archived).toBe(false);
  });

  it('counts the meals that use it', async () => {
    const { recipes, used, unused } = await withMeal();
    expect(await recipes.usage(used.id)).toEqual({ meals: 1 });
    expect(await recipes.usage(unused.id)).toEqual({ meals: 0 });
  });

  it('deletes for good only a deactivated recipe no meal uses (US5.5, US5.6, FR-013)', async () => {
    const { db, recipes, used, unused } = await withMeal();
    await expectDomainError(recipes.deletePermanently(unused.id), 'recipe.notArchived');
    await recipes.archive(used.id);
    await expectDomainError(recipes.deletePermanently(used.id), 'recipe.inUse');
    await recipes.archive(unused.id);
    await recipes.deletePermanently(unused.id);
    expect(await recipes.get(unused.id)).toBeNull();
    expect(
      await db.get('SELECT COUNT(*) AS n FROM recipe_ingredient WHERE recipe_id = ?', [unused.id]),
    ).toEqual({ n: 0 });
    // Its ingredients stay in the catalog: they are managed apart (US6).
    expect(await db.get('SELECT COUNT(*) AS n FROM ingredient')).toEqual({ n: 3 });
  });

  it('a deactivated recipe cannot be edited', async () => {
    const { recipes, unused } = await withMeal();
    await recipes.archive(unused.id);
    await expectDomainError(
      recipes.update(unused.id, lentilsRecipe({ name: 'Crema' })),
      'recipe.archived',
    );
  });
});
