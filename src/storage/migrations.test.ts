import { openNodeSqlite } from '../../test/node-sqlite-driver';
import { migrate, MIGRATIONS, prepareDatabase } from './migrations';
import { createSqlDriver, type SqlDriver } from './sql-driver';

async function preparedDb(): Promise<SqlDriver> {
  const db = createSqlDriver(openNodeSqlite());
  await prepareDatabase(db);
  return db;
}

/** Database with migrations applied up to `version`, to test each migration on its own. */
async function databaseAtVersion(version: number): Promise<SqlDriver> {
  const db = createSqlDriver(openNodeSqlite());
  await db.exec('PRAGMA foreign_keys = ON');
  await migrate(db, { to: version });
  return db;
}

const databaseAtVersion1 = () => databaseAtVersion(1);

async function userVersion(db: SqlDriver): Promise<number> {
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? -1;
}

async function names(db: SqlDriver, type: 'table' | 'index'): Promise<string[]> {
  const rows = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = ? AND name NOT LIKE 'sqlite_%' ORDER BY name",
    [type],
  );
  return rows.map((row) => row.name);
}

const NOW = Date.parse('2026-12-10T12:00:00Z');

async function insertMeal(db: SqlDriver, id: string, mealType: string | null = null) {
  await db.run(
    `INSERT INTO meal (id, eaten_at_utc, eaten_at_tz, eaten_at_offset_min, local_date,
       meal_type, notes, created_at_utc, updated_at_utc)
     VALUES (?, ?, 'Europe/Madrid', 60, '2026-12-10', ?, NULL, ?, ?)`,
    [id, NOW, mealType, NOW, NOW],
  );
}

describe('migration 1', () => {
  it('creates the tables of the data model', async () => {
    const db = await databaseAtVersion1();
    expect(await names(db, 'table')).toEqual([
      'app_state',
      'hidden_food_suggestion',
      'meal',
      'meal_item',
      'symptom',
      'symptom_free_day',
    ]);
  });

  it('creates the indexes of the data model', async () => {
    const db = await databaseAtVersion1();
    expect(await names(db, 'index')).toEqual([
      'meal_item_meal_id',
      'meal_item_name_normalized',
      'meal_local_date',
      'symptom_ended_at_utc',
      'symptom_local_date',
    ]);
  });

  it('records the schema version', async () => {
    const db = await databaseAtVersion1();
    expect(await userVersion(db)).toBe(1);
  });

  it('is idempotent', async () => {
    const db = await databaseAtVersion1();
    await migrate(db, { to: 1 });
    expect(await userVersion(db)).toBe(1);
    expect(await names(db, 'table')).toHaveLength(6);
  });

  it('deletes the foods of a meal together with the meal', async () => {
    const db = await databaseAtVersion1();
    await insertMeal(db, 'meal-1');
    await db.run(
      `INSERT INTO meal_item (id, meal_id, position, name, name_normalized, portion)
       VALUES ('item-1', 'meal-1', 0, 'Pan', 'pan', 'normal')`,
    );
    await db.run("DELETE FROM meal WHERE id = 'meal-1'");
    const remaining = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM meal_item');
    expect(remaining?.n).toBe(0);
  });

  it('rejects foods that point to a missing meal', async () => {
    const db = await databaseAtVersion1();
    await expect(
      db.run(
        `INSERT INTO meal_item (id, meal_id, position, name, name_normalized, portion)
         VALUES ('item-1', 'no-such-meal', 0, 'Pan', 'pan', NULL)`,
      ),
    ).rejects.toThrow();
  });

  it('rejects values outside the allowed lists', async () => {
    const db = await databaseAtVersion1();
    await expect(insertMeal(db, 'meal-x', 'brunch')).rejects.toThrow();
    await insertMeal(db, 'meal-2', 'breakfast');
    await expect(
      db.run(
        `INSERT INTO meal_item (id, meal_id, position, name, name_normalized, portion)
         VALUES ('item-2', 'meal-2', 0, 'Pan', 'pan', 'huge')`,
      ),
    ).rejects.toThrow();
    await expect(
      db.run(
        `INSERT INTO symptom (id, type, other_description, started_at_utc, started_at_tz,
           started_at_offset_min, local_date, intensity, ended_at_utc, auto_closed, notes,
           created_at_utc, updated_at_utc)
         VALUES ('s-1', 'gas', NULL, ?, 'Europe/Madrid', 60, '2026-12-10', 11, NULL, 0, NULL, ?, ?)`,
        [NOW, NOW, NOW],
      ),
    ).rejects.toThrow();
  });
});

describe('migration 2 (spec 2, data-model.md)', () => {
  it('upgrades a version 1 database without touching its meals', async () => {
    const raw = await databaseAtVersion1();
    await insertMeal(raw, 'meal-1', 'breakfast');
    await raw.run(
      `INSERT INTO meal_item (id, meal_id, position, name, name_normalized, portion)
       VALUES ('item-1', 'meal-1', 0, 'Pan', 'pan', 'normal')`,
    );

    await migrate(raw, { to: 2 });

    expect(await userVersion(raw)).toBe(2);
    expect(await raw.all('SELECT id, name, portion, barcode FROM meal_item')).toEqual([
      { id: 'item-1', name: 'Pan', portion: 'normal', barcode: null },
    ]);
    expect(await names(raw, 'table')).toEqual(
      expect.arrayContaining(['off_product', 'barcode_name']),
    );
    expect(await names(raw, 'index')).toContain('meal_item_barcode');
  });

  it('brings a new database to version 2 with the new tables', async () => {
    const db = await databaseAtVersion(2);
    expect(await userVersion(db)).toBe(2);
    const columns = await db.all<{ name: string }>(
      "SELECT name FROM pragma_table_info('off_product')",
    );
    expect(columns.map((c) => c.name)).toEqual([
      'barcode',
      'product_name',
      'product_name_es',
      'brands',
      'quantity',
      'ingredients_text',
      'allergens_tags',
      'traces_tags',
      'fetched_at_utc',
    ]);
    const nameColumns = await db.all<{ name: string }>(
      "SELECT name FROM pragma_table_info('barcode_name')",
    );
    expect(nameColumns.map((c) => c.name)).toEqual(['barcode', 'name', 'updated_at_utc']);
  });
});

describe('migration 3 (spec 3, data-model.md)', () => {
  const NEW_TABLES = [
    'ingredient',
    'meal_item_ingredient',
    'meal_item_ingredient_off',
    'meal_item_ingredient_off_part',
    'off_product_ingredient',
    'recipe',
    'recipe_ingredient',
  ];

  async function columnsOf(db: SqlDriver, table: string): Promise<string[]> {
    const rows = await db.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', [table]);
    return rows.map((row) => row.name);
  }

  async function databaseAtVersion3(): Promise<SqlDriver> {
    return databaseAtVersion(3);
  }

  async function insertRecipe(db: SqlDriver, id: string, name: string, archived: number | null) {
    await db.run(
      `INSERT INTO recipe (id, name, name_normalized, final_weight_g, notes, archived_at_utc,
         created_at_utc, updated_at_utc)
       VALUES (?, ?, ?, NULL, NULL, ?, ?, ?)`,
      [id, name, name.toLowerCase(), archived, NOW, NOW],
    );
  }

  async function insertIngredient(
    db: SqlDriver,
    id: string,
    name: string,
    options: { barcode?: string; archived?: number } = {},
  ) {
    await db.run(
      `INSERT INTO ingredient (id, name, name_normalized, barcode, archived_at_utc,
         created_at_utc, updated_at_utc)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, name, name.toLowerCase(), options.barcode ?? null, options.archived ?? null, NOW, NOW],
    );
  }

  async function insertRecipeIngredient(
    db: SqlDriver,
    id: string,
    recipeId: string,
    ingredientId: string,
    quantity: number | null = null,
    unit: string | null = null,
  ) {
    await db.run(
      `INSERT INTO recipe_ingredient (id, recipe_id, ingredient_id, position, quantity, unit)
       VALUES (?, ?, ?, 0, ?, ?)`,
      [id, recipeId, ingredientId, quantity, unit],
    );
  }

  async function insertDish(db: SqlDriver, recipeId: string | null) {
    await insertMeal(db, 'meal-1');
    await db.run(
      `INSERT INTO meal_item (id, meal_id, position, name, name_normalized, portion, recipe_id)
       VALUES ('item-1', 'meal-1', 0, 'Lentejas de prueba', 'lentejas de prueba', 'normal', ?)`,
      [recipeId],
    );
  }

  async function count(db: SqlDriver, table: string): Promise<number> {
    const row = await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
    return row?.n ?? -1;
  }

  it('upgrades a version 2 database without touching its meals and products', async () => {
    const db = await databaseAtVersion(2);
    await insertMeal(db, 'meal-1', 'lunch');
    await db.run(
      `INSERT INTO meal_item (id, meal_id, position, name, name_normalized, portion, barcode)
       VALUES ('item-1', 'meal-1', 0, 'Yogur', 'yogur', 'normal', '2000000000015')`,
    );
    await db.run(
      `INSERT INTO off_product (barcode, product_name, product_name_es, brands, quantity,
         ingredients_text, allergens_tags, traces_tags, fetched_at_utc)
       VALUES ('2000000000015', 'Plain yogurt', NULL, NULL, NULL, 'Leche', '[]', NULL, ?)`,
      [NOW],
    );

    await migrate(db, { to: 3 });

    expect(await userVersion(db)).toBe(3);
    expect(
      await db.all('SELECT id, name, portion, barcode, recipe_id, modified FROM meal_item'),
    ).toEqual([
      {
        id: 'item-1',
        name: 'Yogur',
        portion: 'normal',
        barcode: '2000000000015',
        recipe_id: null,
        modified: 0,
      },
    ]);
    expect(
      await db.all(
        'SELECT barcode, product_name, ingredients_text, ingredients_requested FROM off_product',
      ),
    ).toEqual([
      {
        barcode: '2000000000015',
        product_name: 'Plain yogurt',
        ingredients_text: 'Leche',
        ingredients_requested: 0,
      },
    ]);
  });

  it('creates the tables and columns of the data model', async () => {
    const db = await databaseAtVersion3();
    expect(await names(db, 'table')).toEqual(expect.arrayContaining(NEW_TABLES));
    expect(await columnsOf(db, 'recipe')).toEqual([
      'id',
      'name',
      'name_normalized',
      'final_weight_g',
      'notes',
      'archived_at_utc',
      'created_at_utc',
      'updated_at_utc',
    ]);
    expect(await columnsOf(db, 'ingredient')).toEqual([
      'id',
      'name',
      'name_normalized',
      'barcode',
      'archived_at_utc',
      'created_at_utc',
      'updated_at_utc',
    ]);
    expect(await columnsOf(db, 'recipe_ingredient')).toEqual([
      'id',
      'recipe_id',
      'ingredient_id',
      'position',
      'quantity',
      'unit',
    ]);
    expect(await columnsOf(db, 'meal_item_ingredient')).toEqual([
      'id',
      'meal_item_id',
      'ingredient_id',
      'position',
      'name',
      'barcode',
      'quantity',
      'unit',
    ]);
    expect(await columnsOf(db, 'meal_item_ingredient_off')).toEqual([
      'meal_item_ingredient_id',
      'ingredients_text',
      'allergens_tags',
      'traces_tags',
      'breakdown_available',
      'fetched_at_utc',
    ]);
    const partColumns = [
      'position',
      'parent_position',
      'depth',
      'off_id',
      'text',
      'percent_estimate',
      'in_taxonomy',
    ];
    expect(await columnsOf(db, 'meal_item_ingredient_off_part')).toEqual([
      'meal_item_ingredient_id',
      ...partColumns,
    ]);
    expect(await columnsOf(db, 'off_product_ingredient')).toEqual(['barcode', ...partColumns]);
    expect(await columnsOf(db, 'meal_item')).toEqual(
      expect.arrayContaining(['recipe_id', 'recipe_final_weight_g', 'modified']),
    );
    expect(await columnsOf(db, 'off_product')).toContain('ingredients_requested');
  });

  it('creates the indexes of the data model', async () => {
    const db = await databaseAtVersion3();
    expect(await names(db, 'index')).toEqual(
      expect.arrayContaining([
        'recipe_active_name',
        'ingredient_active_name',
        'ingredient_barcode',
        'recipe_ingredient_recipe_id',
        'recipe_ingredient_ingredient_id',
        'meal_item_recipe_id',
        'meal_item_ingredient_meal_item_id',
        'meal_item_ingredient_ingredient_id',
        'off_product_ingredient_barcode',
      ]),
    );
  });

  it('brings a new database to the latest version', async () => {
    const db = await preparedDb();
    expect(await userVersion(db)).toBe(MIGRATIONS.length);
    expect(MIGRATIONS.length).toBeGreaterThanOrEqual(3);
  });

  it('allows one active recipe per normalized name, archived ones aside', async () => {
    const db = await databaseAtVersion3();
    await insertRecipe(db, 'r-1', 'Lentejas', null);
    await expect(insertRecipe(db, 'r-2', 'Lentejas', null)).rejects.toThrow();
    await insertRecipe(db, 'r-3', 'Lentejas', NOW);
    await insertRecipe(db, 'r-4', 'Lentejas', NOW);
    expect(await count(db, 'recipe')).toBe(3);
  });

  it('allows one active typed ingredient per name and one ingredient per barcode', async () => {
    const db = await databaseAtVersion3();
    await insertIngredient(db, 'i-1', 'Cebolla');
    await expect(insertIngredient(db, 'i-2', 'Cebolla')).rejects.toThrow();
    await insertIngredient(db, 'i-3', 'Cebolla', { archived: NOW });
    // A scanned product may share its name with a typed ingredient (research R6).
    await insertIngredient(db, 'i-4', 'Cebolla', { barcode: '2000000000053' });
    await expect(
      insertIngredient(db, 'i-5', 'Otro nombre', { barcode: '2000000000053' }),
    ).rejects.toThrow();
    await expect(
      insertIngredient(db, 'i-6', 'Otro nombre', { barcode: '2000000000053', archived: NOW }),
    ).rejects.toThrow();
  });

  it('accepts an amount only with a known unit, and both or neither', async () => {
    const db = await databaseAtVersion3();
    await insertRecipe(db, 'r-1', 'Lentejas', null);
    await insertIngredient(db, 'i-1', 'Lentejas');
    await insertRecipeIngredient(db, 'ri-1', 'r-1', 'i-1', 200, 'g');
    await insertRecipeIngredient(db, 'ri-2', 'r-1', 'i-1', 1.5, 'ml');
    await insertRecipeIngredient(db, 'ri-3', 'r-1', 'i-1', 2, 'unit');
    await insertRecipeIngredient(db, 'ri-4', 'r-1', 'i-1');
    await expect(insertRecipeIngredient(db, 'ri-5', 'r-1', 'i-1', 2, 'kg')).rejects.toThrow();
    await expect(insertRecipeIngredient(db, 'ri-6', 'r-1', 'i-1', 2, null)).rejects.toThrow();
    await expect(insertRecipeIngredient(db, 'ri-7', 'r-1', 'i-1', null, 'g')).rejects.toThrow();

    await insertDish(db, 'r-1');
    const copy = (id: string, quantity: number | null, unit: string | null) =>
      db.run(
        `INSERT INTO meal_item_ingredient (id, meal_item_id, ingredient_id, position, name,
           barcode, quantity, unit)
         VALUES (?, 'item-1', 'i-1', 0, 'Lentejas', NULL, ?, ?)`,
        [id, quantity, unit],
      );
    await copy('c-1', 200, 'g');
    await copy('c-2', null, null);
    await expect(copy('c-3', 2, 'kg')).rejects.toThrow();
    await expect(copy('c-4', 2, null)).rejects.toThrow();
  });

  it('deletes recipe lines with their recipe and dish copies with their meal', async () => {
    const db = await databaseAtVersion3();
    await insertRecipe(db, 'r-1', 'Lentejas', null);
    await insertRecipe(db, 'r-2', 'Guiso', null);
    await insertIngredient(db, 'i-1', 'Lentejas');
    await insertRecipeIngredient(db, 'ri-1', 'r-2', 'i-1');
    await db.run("DELETE FROM recipe WHERE id = 'r-2'");
    expect(await count(db, 'recipe_ingredient')).toBe(0);

    await insertDish(db, 'r-1');
    await db.run(
      `INSERT INTO meal_item_ingredient (id, meal_item_id, ingredient_id, position, name)
       VALUES ('c-1', 'item-1', 'i-1', 0, 'Tomate frito')`,
    );
    await db.run(
      `INSERT INTO meal_item_ingredient_off (meal_item_ingredient_id, ingredients_text,
         allergens_tags, traces_tags, breakdown_available, fetched_at_utc)
       VALUES ('c-1', 'Tomate', NULL, NULL, 1, ?)`,
      [NOW],
    );
    await db.run(
      `INSERT INTO meal_item_ingredient_off_part (meal_item_ingredient_id, position,
         parent_position, depth, off_id, text, percent_estimate, in_taxonomy)
       VALUES ('c-1', 0, NULL, 0, 'en:tomato', 'Tomate', 80, 1)`,
    );
    await db.run("DELETE FROM meal WHERE id = 'meal-1'");
    expect(await count(db, 'meal_item_ingredient')).toBe(0);
    expect(await count(db, 'meal_item_ingredient_off')).toBe(0);
    expect(await count(db, 'meal_item_ingredient_off_part')).toBe(0);
  });

  it("deletes a product's breakdown with the product", async () => {
    const db = await databaseAtVersion3();
    await db.run(
      `INSERT INTO off_product (barcode, fetched_at_utc, ingredients_requested)
       VALUES ('2000000000053', ?, 1)`,
      [NOW],
    );
    await db.run(
      `INSERT INTO off_product_ingredient (barcode, position, parent_position, depth, off_id,
         text, percent_estimate, in_taxonomy)
       VALUES ('2000000000053', 0, NULL, 0, 'en:tomato', 'Tomate', 80, 1)`,
    );
    await db.run("DELETE FROM off_product WHERE barcode = '2000000000053'");
    expect(await count(db, 'off_product_ingredient')).toBe(0);
  });

  it('refuses to delete a recipe or an ingredient that is in use (research R5)', async () => {
    const db = await databaseAtVersion3();
    await insertRecipe(db, 'r-1', 'Lentejas', NOW);
    await insertRecipe(db, 'r-2', 'Guiso', NOW);
    await insertIngredient(db, 'i-1', 'Lentejas', { archived: NOW });
    await insertIngredient(db, 'i-2', 'Ajo', { archived: NOW });
    await insertRecipeIngredient(db, 'ri-1', 'r-2', 'i-1');
    await insertDish(db, 'r-1');
    await db.run(
      `INSERT INTO meal_item_ingredient (id, meal_item_id, ingredient_id, position, name)
       VALUES ('c-1', 'item-1', 'i-2', 0, 'Ajo')`,
    );

    await expect(db.run("DELETE FROM recipe WHERE id = 'r-1'")).rejects.toThrow();
    await expect(db.run("DELETE FROM ingredient WHERE id = 'i-1'")).rejects.toThrow();
    await expect(db.run("DELETE FROM ingredient WHERE id = 'i-2'")).rejects.toThrow();
    expect(await count(db, 'recipe')).toBe(2);
    expect(await count(db, 'ingredient')).toBe(2);
  });

  it('rejects copies and lines that point to missing rows', async () => {
    const db = await databaseAtVersion3();
    await expect(
      insertRecipeIngredient(db, 'ri-1', 'no-recipe', 'no-ingredient'),
    ).rejects.toThrow();
    await expect(insertDish(db, 'no-recipe')).rejects.toThrow();
  });
});
