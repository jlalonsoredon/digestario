import { type MealInput, type MealType, type Portion, validateMeal } from '@/domain/meal';
import type { Instant, LocalDate, RecordedTime } from '@/domain/time';

import type { SqlDriver } from '../sql-driver';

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
        for (const [position, item] of valid.items.entries()) {
          await tx.run(
            `INSERT INTO meal_item (id, meal_id, position, name, name_normalized, portion)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              meal.items[position]?.id ?? null,
              meal.id,
              position,
              item.name,
              item.nameNormalized,
              item.portion,
            ],
          );
        }
      });
      return meal;
    },

    async listByLocalDate(date) {
      const meals = await db.all<MealRow>(
        `SELECT id, eaten_at_utc, eaten_at_tz, eaten_at_offset_min, local_date, meal_type, notes
         FROM meal WHERE local_date = ? ORDER BY eaten_at_utc, created_at_utc`,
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
      return meals.map((row) => ({
        id: row.id,
        eatenAt: { utc: row.eaten_at_utc, tz: row.eaten_at_tz, offsetMin: row.eaten_at_offset_min },
        localDate: row.local_date,
        mealType: row.meal_type as MealType | null,
        notes: row.notes,
        items: byMeal.get(row.id) ?? [],
      }));
    },
  };
}
