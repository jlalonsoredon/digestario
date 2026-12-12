import { openNodeSqlite } from '../../test/node-sqlite-driver';
import { migrate, prepareDatabase } from './migrations';
import { createSqlDriver, type SqlDriver } from './sql-driver';

async function preparedDb(): Promise<SqlDriver> {
  const db = createSqlDriver(openNodeSqlite());
  await prepareDatabase(db);
  return db;
}

/** Database with only migration 1 applied, to test that migration on its own. */
async function databaseAtVersion1(): Promise<SqlDriver> {
  const db = createSqlDriver(openNodeSqlite());
  await db.exec('PRAGMA foreign_keys = ON');
  await migrate(db, { to: 1 });
  return db;
}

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

    await prepareDatabase(raw);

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
    const db = await preparedDb();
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
