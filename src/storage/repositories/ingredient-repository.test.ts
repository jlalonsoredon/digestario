import { normalizeFoodName } from '@/domain/food-name';

import { openTestDatabase, sequentialIds } from '../../../test/test-database';
import type { SqlDriver } from '../sql-driver';
import { buildDishSnapshot } from '@/domain/dish';

import { lentilsRecipe, typedIngredient } from '../../../test/recipe-builders';
import { createIngredientRepository } from './ingredient-repository';
import { createMealRepository } from './meal-repository';
import { createRecipeRepository } from './recipe-repository';
import { createSuggestionRepository } from './suggestion-repository';

const NOW = Date.parse('2026-12-14T12:00:00Z');
const MADRID = { tz: 'Europe/Madrid', offsetMin: 60 };
const TOMATO_CODE = '2000000000053';

async function setup(history: string[] = []) {
  const db = await openTestDatabase();
  const deps = { newId: sequentialIds('ing'), now: () => NOW };
  const meals = createMealRepository(db, { newId: sequentialIds('meal'), now: () => NOW });
  for (const [index, name] of history.entries()) {
    await meals.create({
      eatenAt: { utc: NOW - (index + 1) * 3_600_000, ...MADRID },
      mealType: null,
      items: [{ name, portion: null }],
      notes: '',
    });
  }
  const ingredients = createIngredientRepository(db, deps);
  const create = (name: string, barcode?: string) =>
    db.transaction((tx) =>
      ingredients.findOrCreate(tx, {
        kind: 'new',
        name,
        nameNormalized: normalizeFoodName(name),
        ...(barcode === undefined ? {} : { barcode }),
      }),
    );
  return { db, ingredients, create, suggestions: createSuggestionRepository(db) };
}

const myName = (db: SqlDriver) =>
  db.get<{ name: string }>('SELECT name FROM barcode_name WHERE barcode = ?', [TOMATO_CODE]);

async function rows(db: SqlDriver) {
  return db.all<{ id: string; name: string; barcode: string | null }>(
    'SELECT id, name, barcode FROM ingredient ORDER BY id',
  );
}

describe('IngredientRepository.findOrCreate (FR-007, FR-009, research R6, data-model.md ingredient)', () => {
  it('creates a typed ingredient once and reuses it by normalized name', async () => {
    const { db, create } = await setup();
    const first = await create('Cebolla');
    const again = await create('cebolla');
    expect(again).toBe(first);
    expect(await rows(db)).toEqual([{ id: first, name: 'Cebolla', barcode: null }]);
  });

  it('keeps one ingredient per barcode, whatever its name', async () => {
    const { db, create } = await setup();
    const first = await create('Tomate frito de prueba', TOMATO_CODE);
    const again = await create('Otro nombre', TOMATO_CODE);
    expect(again).toBe(first);
    expect(await rows(db)).toHaveLength(1);
  });

  it('a new name for a known code renames its ingredient and becomes my name for the code (spec 3 Edge Cases)', async () => {
    const { db, create } = await setup();
    const id = await create('Tomate frito de prueba', TOMATO_CODE);
    expect(await create('Mi tomate', TOMATO_CODE)).toBe(id);
    expect(await rows(db)).toEqual([{ id, name: 'Mi tomate', barcode: TOMATO_CODE }]);
    expect(await myName(db)).toEqual({ name: 'Mi tomate' });
  });

  it('a name typed for a code without data becomes my name for the code', async () => {
    const { db, create } = await setup();
    await create('Mayonesa de prueba', TOMATO_CODE);
    expect(await myName(db)).toEqual({ name: 'Mayonesa de prueba' });
  });

  it('the Open Food Facts name is not saved as mine', async () => {
    const { db, create } = await setup();
    await db.run(
      `INSERT INTO off_product (barcode, product_name, product_name_es, fetched_at_utc)
       VALUES (?, ?, ?, ?)`,
      [TOMATO_CODE, 'Fried tomato', 'Tomate frito de prueba', NOW],
    );
    await create('Tomate frito de prueba', TOMATO_CODE);
    expect(await myName(db)).toBeNull();
  });

  it('keeps a scanned product apart from a typed ingredient with the same name', async () => {
    const { db, create } = await setup();
    const typed = await create('Tomate frito');
    const scanned = await create('Tomate frito', TOMATO_CODE);
    expect(scanned).not.toBe(typed);
    expect(await rows(db)).toEqual([
      { id: typed, name: 'Tomate frito', barcode: null },
      { id: scanned, name: 'Tomate frito', barcode: TOMATO_CODE },
    ]);
  });

  it('creates a new typed ingredient when the one with that name is deactivated', async () => {
    const { db, create } = await setup();
    const old = await create('Ajo');
    await db.run('UPDATE ingredient SET archived_at_utc = ? WHERE id = ?', [NOW, old]);
    const fresh = await create('Ajo');
    expect(fresh).not.toBe(old);
  });

  it('reactivates a deactivated scanned product when it is used again', async () => {
    const { db, create } = await setup();
    const old = await create('Tomate frito de prueba', TOMATO_CODE);
    await db.run('UPDATE ingredient SET archived_at_utc = ? WHERE id = ?', [NOW, old]);
    expect(await create('Tomate frito de prueba', TOMATO_CODE)).toBe(old);
    expect(await db.get('SELECT archived_at_utc FROM ingredient WHERE id = ?', [old])).toEqual({
      archived_at_utc: null,
    });
  });

  it('returns an existing ingredient by id and rejects an unknown one', async () => {
    const { db, ingredients, create } = await setup();
    const id = await create('Lentejas');
    expect(
      await db.transaction((tx) => ingredients.findOrCreate(tx, { kind: 'existing', id })),
    ).toBe(id);
    await expect(
      db.transaction((tx) => ingredients.findOrCreate(tx, { kind: 'existing', id: 'missing' })),
    ).rejects.toThrow();
  });
});

describe('IngredientRepository.search (FR-008, research R7)', () => {
  it('suggests catalog ingredients first, alphabetically, then foods from the history', async () => {
    const { ingredients, create } = await setup(['Cebolleta asada', 'Sopa de cebolla']);
    await create('Cebolla roja');
    await create('Cebolla');
    expect(await ingredients.search('ceboll', 10)).toEqual([
      { kind: 'ingredient', id: expect.any(String), name: 'Cebolla' },
      { kind: 'ingredient', id: expect.any(String), name: 'Cebolla roja' },
      { kind: 'food', name: 'Cebolleta asada' },
      { kind: 'food', name: 'Sopa de cebolla' },
    ]);
  });

  it('marks scanned products with their barcode', async () => {
    const { ingredients, create } = await setup();
    const id = await create('Tomate frito de prueba', TOMATO_CODE);
    expect(await ingredients.search('tomate', 10)).toEqual([
      { kind: 'ingredient', id, name: 'Tomate frito de prueba', barcode: TOMATO_CODE },
    ]);
  });

  it('does not repeat a history food that is already in the catalog', async () => {
    const { ingredients, create } = await setup(['cebolla ']);
    await create('Cebolla');
    expect(await ingredients.search('ceb', 10)).toEqual([
      { kind: 'ingredient', id: expect.any(String), name: 'Cebolla' },
    ]);
  });

  it('leaves out deactivated ingredients and hidden history foods', async () => {
    const { db, ingredients, create, suggestions } = await setup(['Ajo negro', 'Ajo tierno']);
    const id = await create('Ajo');
    await db.run('UPDATE ingredient SET archived_at_utc = ? WHERE id = ?', [NOW, id]);
    await suggestions.hide('Ajo tierno');
    expect(await ingredients.search('ajo', 10)).toEqual([{ kind: 'food', name: 'Ajo negro' }]);
  });

  it('ignores case, accents and extra spaces, and respects the limit', async () => {
    const { ingredients, create } = await setup(['Plátano']);
    await create('Plátano macho');
    expect(await ingredients.search('  PLATANO ', 10)).toHaveLength(2);
    expect(await ingredients.search('platano', 1)).toEqual([
      { kind: 'ingredient', id: expect.any(String), name: 'Plátano macho' },
    ]);
    expect(await ingredients.search('   ', 10)).toEqual([]);
  });
});

describe('IngredientRepository.rename (FR-009, research R6)', () => {
  it('renaming an ingredient with a code makes that name mine for the code', async () => {
    const { db, ingredients, create } = await setup();
    const id = await create('Tomate frito de prueba', TOMATO_CODE);
    await ingredients.rename(id, '  Mi tomate frito ');
    expect(await rows(db)).toEqual([{ id, name: 'Mi tomate frito', barcode: TOMATO_CODE }]);
    expect(await db.get('SELECT name FROM barcode_name WHERE barcode = ?', [TOMATO_CODE])).toEqual({
      name: 'Mi tomate frito',
    });
  });

  it('renaming a typed ingredient does not touch the names of codes', async () => {
    const { db, ingredients, create } = await setup();
    const id = await create('Cebolla');
    await ingredients.rename(id, 'Cebolla morada');
    expect(await rows(db)).toEqual([{ id, name: 'Cebolla morada', barcode: null }]);
    expect(await db.get('SELECT COUNT(*) AS n FROM barcode_name')).toEqual({ n: 0 });
  });

  it('rejects the name of another active typed ingredient', async () => {
    const { ingredients, create } = await setup();
    await create('Cebolla');
    const id = await create('Ajo');
    await expect(ingredients.rename(id, 'CEBOLLA')).rejects.toMatchObject({
      code: 'ingredient.nameTaken',
    });
  });

  it('rejects an empty name', async () => {
    const { ingredients, create } = await setup();
    const id = await create('Ajo');
    await expect(ingredients.rename(id, '  ')).rejects.toMatchObject({
      code: 'recipe.ingredientNameEmpty',
    });
  });
});

describe('IngredientRepository · catalog management (FR-010 to FR-013, US6)', () => {
  async function withUses() {
    const db = await openTestDatabase();
    const deps = { newId: sequentialIds('x'), now: () => NOW };
    const ingredients = createIngredientRepository(db, deps);
    const recipes = createRecipeRepository(db, { ...deps, ingredients });
    const lentils = await recipes.create(lentilsRecipe());
    const soup = await recipes.create(
      lentilsRecipe({ name: 'Sopa de prueba', ingredients: [typedIngredient('Cebolla')] }),
    );
    await recipes.create(
      lentilsRecipe({ name: 'Crema de prueba', ingredients: [typedIngredient('Calabaza')] }),
    );
    const meals = createMealRepository(db, { newId: sequentialIds('m'), now: () => NOW });
    await meals.create({
      eatenAt: { utc: NOW - 3_600_000, ...MADRID },
      mealType: 'lunch',
      items: [{ name: lentils.name, portion: null, dish: buildDishSnapshot(lentils, {}) }],
      notes: '',
    });
    const id = async (name: string) =>
      (await db.get<{ id: string }>('SELECT id FROM ingredient WHERE name = ?', [name]))!.id;
    const createTyped = (name: string) =>
      db.transaction((tx) =>
        ingredients.findOrCreate(tx, {
          kind: 'new',
          name,
          nameNormalized: normalizeFoodName(name),
        }),
      );
    return { db, ingredients, recipes, lentils, soup, id, createTyped };
  }

  it('lists the active ingredients by name with how many active recipes use them (US6.1)', async () => {
    const { ingredients, recipes, soup } = await withUses();
    await recipes.archive(soup.id);
    expect(await ingredients.listActive()).toEqual([
      { id: expect.any(String), name: 'Ajo', recipes: 1 },
      { id: expect.any(String), name: 'Calabaza', recipes: 1 },
      { id: expect.any(String), name: 'Cebolla', recipes: 1 },
      { id: expect.any(String), name: 'Lentejas', recipes: 1 },
    ]);
  });

  it('renaming changes it in every recipe and in no saved meal (US6.2, FR-010)', async () => {
    const { db, ingredients, recipes, lentils, soup, id } = await withUses();
    await ingredients.rename(await id('Cebolla'), 'Cebolla morada');
    expect((await recipes.get(lentils.id))?.ingredients.map((line) => line.name)).toContain(
      'Cebolla morada',
    );
    expect((await recipes.get(soup.id))?.ingredients[0]?.name).toBe('Cebolla morada');
    expect(
      await db.all("SELECT name FROM meal_item_ingredient WHERE name LIKE 'Cebolla%'"),
    ).toEqual([{ name: 'Cebolla' }]);
  });

  it('a name another active ingredient has is refused (US6.3)', async () => {
    const { ingredients, id } = await withUses();
    await expect(ingredients.rename(await id('Ajo'), 'cebolla')).rejects.toMatchObject({
      code: 'ingredient.nameTaken',
    });
  });

  it('deactivating takes it out of the suggestions; recipes keep it marked (US6.4)', async () => {
    const { ingredients, recipes, soup, id } = await withUses();
    const onion = await id('Cebolla');
    await ingredients.archive(onion);
    expect(await ingredients.search('ceboll', 5)).toEqual([]);
    expect((await recipes.get(soup.id))?.ingredients[0]).toMatchObject({
      ingredientId: onion,
      archived: true,
    });
    expect(await ingredients.listArchived()).toEqual([{ id: onion, name: 'Cebolla', recipes: 2 }]);
    expect((await ingredients.listActive()).map((line) => line.name)).not.toContain('Cebolla');
  });

  it('reactivating brings it back, with a new name if its own is taken (US6.5, FR-012)', async () => {
    const { ingredients, id, createTyped } = await withUses();
    const onion = await id('Cebolla');
    await ingredients.archive(onion);
    await ingredients.reactivate(onion);
    expect((await ingredients.search('ceboll', 5))[0]).toMatchObject({ id: onion });

    await ingredients.archive(onion);
    const fresh = await createTyped('CEBOLLA');
    expect(fresh).not.toBe(onion);
    await expect(ingredients.reactivate(onion)).rejects.toMatchObject({
      code: 'ingredient.nameTaken',
    });
    await ingredients.reactivate(onion, 'Cebolla de antes');
    expect((await ingredients.search('cebolla de', 5))[0]).toMatchObject({
      id: onion,
      name: 'Cebolla de antes',
    });
  });

  it('says where it is used (FR-013)', async () => {
    const { ingredients, id } = await withUses();
    expect(await ingredients.usage(await id('Cebolla'))).toEqual({
      recipes: ['Lentejas de prueba', 'Sopa de prueba'],
      meals: 1,
    });
    expect(await ingredients.usage(await id('Calabaza'))).toEqual({
      recipes: ['Crema de prueba'],
      meals: 0,
    });
  });

  it('deletes for good only a deactivated ingredient no recipe and no meal uses (US6.6)', async () => {
    const { db, ingredients, recipes, id, createTyped } = await withUses();
    const spare = await createTyped('Perejil');
    await expect(ingredients.deletePermanently(spare)).rejects.toMatchObject({
      code: 'ingredient.notArchived',
    });
    await ingredients.archive(spare);
    await ingredients.deletePermanently(spare);
    expect(await db.get('SELECT id FROM ingredient WHERE id = ?', [spare])).toBeNull();

    const pumpkin = await id('Calabaza');
    await ingredients.archive(pumpkin);
    await expect(ingredients.deletePermanently(pumpkin)).rejects.toMatchObject({
      code: 'ingredient.inUse',
    });
    // Only meals left: still in use.
    const garlic = await id('Ajo');
    await ingredients.archive(garlic);
    const lentils = (await recipes.listActive()).find((r) => r.name === 'Lentejas de prueba')!;
    await recipes.archive(lentils.id);
    await recipes.deletePermanently(lentils.id).catch(() => undefined); // a meal uses it
    await expect(ingredients.deletePermanently(garlic)).rejects.toMatchObject({
      code: 'ingredient.inUse',
    });
  });
});
