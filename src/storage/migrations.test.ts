import { openNodeSqlite } from '../../test/node-sqlite-driver';
import { MIGRATIONS, prepareDatabase } from './migrations';
import { createSqlDriver, type SqlDriver } from './sql-driver';

async function preparedDb(): Promise<SqlDriver> {
  const db = createSqlDriver(openNodeSqlite());
  await prepareDatabase(db);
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
    const db = await preparedDb();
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
    const db = await preparedDb();
    expect(await names(db, 'index')).toEqual([
      'meal_item_meal_id',
      'meal_item_name_normalized',
      'meal_local_date',
      'symptom_ended_at_utc',
      'symptom_local_date',
    ]);
  });

  it('records the schema version', async () => {
    const db = await preparedDb();
    expect(await userVersion(db)).toBe(MIGRATIONS.length);
    expect(MIGRATIONS.length).toBe(1);
  });

  it('is idempotent', async () => {
    const db = await preparedDb();
    await prepareDatabase(db);
    expect(await userVersion(db)).toBe(1);
    expect(await names(db, 'table')).toHaveLength(6);
  });

  it('deletes the foods of a meal together with the meal', async () => {
    const db = await preparedDb();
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
    const db = await preparedDb();
    await expect(
      db.run(
        `INSERT INTO meal_item (id, meal_id, position, name, name_normalized, portion)
         VALUES ('item-1', 'no-such-meal', 0, 'Pan', 'pan', NULL)`,
      ),
    ).rejects.toThrow();
  });

  it('rejects values outside the allowed lists', async () => {
    const db = await preparedDb();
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
