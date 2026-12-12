import {
  type MealInput,
  type MealType,
  type Portion,
  validateMeal,
  type ValidMeal,
} from '@/domain/meal';
import type { Instant, LocalDate, RecordedTime } from '@/domain/time';

import type { SqlDriver, SqlExecutor } from '../sql-driver';

export interface MealItem {
  id: string;
  name: string;
  portion: Portion | null;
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

type ItemRow = { id: string; meal_id: string; name: string; portion: string | null };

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
      `INSERT INTO meal_item (id, meal_id, position, name, name_normalized, portion)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [ids[position] ?? null, mealId, position, item.name, item.nameNormalized, item.portion],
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
        items: valid.items.map((item) => ({
          id: deps.newId(),
          name: item.name,
          portion: item.portion,
        })),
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
      });
      return meal;
    },

    async get(id) {
      const row = await db.get<MealRow>(`SELECT ${MEAL_COLUMNS} FROM meal WHERE id = ?`, [id]);
      if (row === null) return null;
      const items = await db.all<ItemRow>(
        'SELECT id, meal_id, name, portion FROM meal_item WHERE meal_id = ? ORDER BY position',
        [id],
      );
      return toMeal(
        row,
        items.map((item) => ({
          id: item.id,
          name: item.name,
          portion: item.portion as Portion | null,
        })),
      );
    },

    async update(id, input) {
      const now = deps.now();
      const valid = validateMeal(input, now);
      const items = valid.items.map((item) => ({
        id: deps.newId(),
        name: item.name,
        portion: item.portion,
      }));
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
        `SELECT mi.id, mi.meal_id, mi.name, mi.portion
         FROM meal_item mi JOIN meal m ON m.id = mi.meal_id
         WHERE m.local_date = ? ORDER BY mi.meal_id, mi.position`,
        [date],
      );
      const byMeal = new Map<string, MealItem[]>();
      for (const row of items) {
        const list = byMeal.get(row.meal_id) ?? [];
        list.push({ id: row.id, name: row.name, portion: row.portion as Portion | null });
        byMeal.set(row.meal_id, list);
      }
      return meals.map((row) => toMeal(row, byMeal.get(row.id) ?? []));
    },
  };
}
