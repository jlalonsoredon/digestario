import {
  type MealInput,
  type MealType,
  type Portion,
  validateMeal,
  type ValidMeal,
} from '@/domain/meal';
import { shouldRememberName } from '@/domain/product-name';
import type { Instant, LocalDate, RecordedTime } from '@/domain/time';

import type { SqlDriver, SqlExecutor } from '../sql-driver';

export interface MealItem {
  id: string;
  name: string;
  portion: Portion | null;
  /** Code the food was filled from (spec 2, FR-013); absent when typed or suggested. */
  barcode?: string;
}

export interface Meal {
  id: string;
  eatenAt: RecordedTime;
  localDate: LocalDate;
  mealType: MealType | null;
  notes: string | null;
  items: MealItem[];
}

export interface MealRepository {
  create(input: MealInput): Promise<Meal>;
  get(id: string): Promise<Meal | null>;
  /** Replaces every field and food of the meal; a meal always keeps at least one food. */
  update(id: string, input: MealInput): Promise<Meal>;
  delete(id: string): Promise<void>;
  listByLocalDate(date: LocalDate): Promise<Meal[]>;
}

export interface RepositoryDeps {
  newId: () => string;
  now: () => Instant;
}

type MealRow = {
  id: string;
  eaten_at_utc: number;
  eaten_at_tz: string;
  eaten_at_offset_min: number;
  local_date: string;
  meal_type: string | null;
  notes: string | null;
};

type ItemRow = {
  id: string;
  meal_id: string;
  name: string;
  portion: string | null;
  barcode: string | null;
};

function toItem(row: ItemRow): MealItem {
  const item: MealItem = { id: row.id, name: row.name, portion: row.portion as Portion | null };
  return row.barcode === null ? item : { ...item, barcode: row.barcode };
}

function newItems(valid: ValidMeal, newId: () => string): MealItem[] {
  return valid.items.map((item) => {
    const stored: MealItem = { id: newId(), name: item.name, portion: item.portion };
    return item.barcode === undefined ? stored : { ...stored, barcode: item.barcode };
  });
}

const MEAL_COLUMNS =
  'id, eaten_at_utc, eaten_at_tz, eaten_at_offset_min, local_date, meal_type, notes';

function toMeal(row: MealRow, items: MealItem[]): Meal {
  return {
    id: row.id,
    eatenAt: { utc: row.eaten_at_utc, tz: row.eaten_at_tz, offsetMin: row.eaten_at_offset_min },
    localDate: row.local_date,
    mealType: row.meal_type as MealType | null,
    notes: row.notes,
    items,
  };
}

async function insertItems(
  tx: SqlExecutor,
  mealId: string,
  items: ValidMeal['items'],
  ids: string[],
): Promise<void> {
  for (const [position, item] of items.entries()) {
    await tx.run(
      `INSERT INTO meal_item (id, meal_id, position, name, name_normalized, portion, barcode)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        ids[position] ?? null,
        mealId,
        position,
        item.name,
        item.nameNormalized,
        item.portion,
        item.barcode ?? null,
      ],
    );
  }
}

/**
 * Spec 2, FR-014: each linked food's name becomes my name for its code when I already had one,
 * when Open Food Facts has no name for it, or when it differs from theirs.
 */
async function rememberNames(tx: SqlExecutor, items: ValidMeal['items'], now: Instant) {
  for (const item of items) {
    if (item.barcode === undefined) continue;
    const mine = await tx.get<{ name: string }>('SELECT name FROM barcode_name WHERE barcode = ?', [
      item.barcode,
    ]);
    const off = await tx.get<{ product_name: string | null; product_name_es: string | null }>(
      'SELECT product_name, product_name_es FROM off_product WHERE barcode = ?',
      [item.barcode],
    );
    const product = off && { productName: off.product_name, productNameEs: off.product_name_es };
    if (!shouldRememberName(item.name, product, mine?.name ?? null)) continue;
    await tx.run(
      `INSERT INTO barcode_name (barcode, name, updated_at_utc) VALUES (?, ?, ?)
       ON CONFLICT(barcode) DO UPDATE SET name = excluded.name, updated_at_utc = excluded.updated_at_utc`,
      [item.barcode, item.name, now],
    );
  }
}

/** FR-011: a hidden suggestion that no record uses any more is forgotten. */
async function forgetUnusedHiddenSuggestions(tx: SqlExecutor): Promise<void> {
  await tx.run(
    `DELETE FROM hidden_food_suggestion
     WHERE name_normalized NOT IN (SELECT name_normalized FROM meal_item)`,
  );
}

export function createMealRepository(db: SqlDriver, deps: RepositoryDeps): MealRepository {
  return {
    async create(input) {
      const now = deps.now();
      const valid = validateMeal(input, now);
      const meal: Meal = {
        id: deps.newId(),
        eatenAt: valid.eatenAt,
        localDate: valid.localDate,
        mealType: valid.mealType,
        notes: valid.notes,
        items: newItems(valid, deps.newId),
      };

      await db.transaction(async (tx) => {
        await tx.run(
          `INSERT INTO meal (id, eaten_at_utc, eaten_at_tz, eaten_at_offset_min, local_date,
             meal_type, notes, created_at_utc, updated_at_utc)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            meal.id,
            meal.eatenAt.utc,
            meal.eatenAt.tz,
            meal.eatenAt.offsetMin,
            meal.localDate,
            meal.mealType,
            meal.notes,
            now,
            now,
          ],
        );
        await insertItems(
          tx,
          meal.id,
          valid.items,
          meal.items.map((item) => item.id),
        );
        await rememberNames(tx, valid.items, now);
      });
      return meal;
    },

    async get(id) {
      const row = await db.get<MealRow>(`SELECT ${MEAL_COLUMNS} FROM meal WHERE id = ?`, [id]);
      if (row === null) return null;
      const items = await db.all<ItemRow>(
        `SELECT id, meal_id, name, portion, barcode FROM meal_item
         WHERE meal_id = ? ORDER BY position`,
        [id],
      );
      return toMeal(row, items.map(toItem));
    },

    async update(id, input) {
      const now = deps.now();
      const valid = validateMeal(input, now);
      const items = newItems(valid, deps.newId);
      await db.transaction(async (tx) => {
        const existing = await tx.get<{ id: string }>('SELECT id FROM meal WHERE id = ?', [id]);
        if (existing === null) throw new Error('Meal not found');
        await tx.run(
          `UPDATE meal SET eaten_at_utc = ?, eaten_at_tz = ?, eaten_at_offset_min = ?,
             local_date = ?, meal_type = ?, notes = ?, updated_at_utc = ?
           WHERE id = ?`,
          [
            valid.eatenAt.utc,
            valid.eatenAt.tz,
            valid.eatenAt.offsetMin,
            valid.localDate,
            valid.mealType,
            valid.notes,
            now,
            id,
          ],
        );
        await tx.run('DELETE FROM meal_item WHERE meal_id = ?', [id]);
        await insertItems(
          tx,
          id,
          valid.items,
          items.map((item) => item.id),
        );
        await rememberNames(tx, valid.items, now);
        await forgetUnusedHiddenSuggestions(tx);
      });
      return {
        id,
        eatenAt: valid.eatenAt,
        localDate: valid.localDate,
        mealType: valid.mealType,
        notes: valid.notes,
        items,
      };
    },

    async delete(id) {
      await db.transaction(async (tx) => {
        await tx.run('DELETE FROM meal WHERE id = ?', [id]); // foods go with it (ON DELETE CASCADE)
        await forgetUnusedHiddenSuggestions(tx);
      });
    },

    async listByLocalDate(date) {
      const meals = await db.all<MealRow>(
        `SELECT ${MEAL_COLUMNS} FROM meal WHERE local_date = ? ORDER BY eaten_at_utc, created_at_utc`,
        [date],
      );
      const items = await db.all<ItemRow>(
        `SELECT mi.id, mi.meal_id, mi.name, mi.portion, mi.barcode
         FROM meal_item mi JOIN meal m ON m.id = mi.meal_id
         WHERE m.local_date = ? ORDER BY mi.meal_id, mi.position`,
        [date],
      );
      const byMeal = new Map<string, MealItem[]>();
      for (const row of items) {
        const list = byMeal.get(row.meal_id) ?? [];
        list.push(toItem(row));
        byMeal.set(row.meal_id, list);
      }
      return meals.map((row) => toMeal(row, byMeal.get(row.id) ?? []));
    },
  };
}
