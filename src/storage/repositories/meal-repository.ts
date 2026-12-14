import type { DishIngredient, DishSnapshot } from '@/domain/dish';
import {
  type MealInput,
  type MealType,
  type Portion,
  validateMeal,
  type ValidMeal,
} from '@/domain/meal';
import { shouldRememberName } from '@/domain/product-name';
import type { Unit } from '@/domain/recipe';
import type { Instant, LocalDate, RecordedTime } from '@/domain/time';

import type { SqlDriver, SqlExecutor } from '../sql-driver';
import { PART_COLUMNS, partValues, toPart } from './off-product-repository';

export interface MealItem {
  id: string;
  name: string;
  portion: Portion | null;
  /** Code the food was filled from (spec 2, FR-013); absent when typed or suggested. */
  barcode?: string;
  /** Present for a recipe dish (spec 3, FR-019): whether it was adjusted, whether the recipe is active. */
  recipe?: { modified: boolean; active: boolean };
  /** The dish copy (FR-016); only from `get`, not in the day list (research R10). */
  dish?: DishSnapshot;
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
  recipe_id: string | null;
  recipe_final_weight_g: number | null;
  modified: number;
  recipe_active: number | null;
};

const ITEM_COLUMNS = `mi.id, mi.meal_id, mi.name, mi.portion, mi.barcode, mi.recipe_id,
  mi.recipe_final_weight_g, mi.modified,
  CASE WHEN r.id IS NULL THEN NULL WHEN r.archived_at_utc IS NULL THEN 1 ELSE 0 END AS recipe_active`;
const ITEM_FROM = 'meal_item mi LEFT JOIN recipe r ON r.id = mi.recipe_id';

function toItem(row: ItemRow): MealItem {
  const item: MealItem = { id: row.id, name: row.name, portion: row.portion as Portion | null };
  if (row.barcode !== null) item.barcode = row.barcode;
  if (row.recipe_id !== null) {
    item.recipe = { modified: row.modified === 1, active: row.recipe_active === 1 };
  }
  return item;
}

type CopyRow = {
  id: string;
  ingredient_id: string;
  name: string;
  barcode: string | null;
  quantity: number | null;
  unit: string | null;
  off_ingredient: string | null;
  ingredients_text: string | null;
  allergens_tags: string | null;
  traces_tags: string | null;
  breakdown_available: number | null;
  fetched_at_utc: number | null;
};

function tags(json: string | null): string[] | null {
  if (json === null) return null;
  const value: unknown = JSON.parse(json);
  return Array.isArray(value)
    ? value.filter((tag): tag is string => typeof tag === 'string')
    : null;
}

/** Rebuilds the copy of a dish from its rows (FR-016). */
async function readDish(tx: Pick<SqlExecutor, 'all'>, row: ItemRow): Promise<DishSnapshot> {
  const copies = await tx.all<CopyRow>(
    `SELECT c.id, c.ingredient_id, c.name, c.barcode, c.quantity, c.unit,
       o.meal_item_ingredient_id AS off_ingredient, o.ingredients_text, o.allergens_tags,
       o.traces_tags, o.breakdown_available, o.fetched_at_utc
     FROM meal_item_ingredient c
     LEFT JOIN meal_item_ingredient_off o ON o.meal_item_ingredient_id = c.id
     WHERE c.meal_item_id = ? ORDER BY c.position`,
    [row.id],
  );
  const ingredients: DishIngredient[] = [];
  for (const copy of copies) {
    let off: DishIngredient['off'] = null;
    if (copy.off_ingredient !== null) {
      const parts =
        copy.breakdown_available === 1
          ? (
              await tx.all<Parameters<typeof toPart>[0]>(
                `SELECT ${PART_COLUMNS} FROM meal_item_ingredient_off_part
                 WHERE meal_item_ingredient_id = ? ORDER BY position`,
                [copy.id],
              )
            ).map(toPart)
          : null;
      off = {
        ingredientsText: copy.ingredients_text,
        allergens: tags(copy.allergens_tags),
        traces: tags(copy.traces_tags),
        breakdown: parts,
        fetchedAtUtc: copy.fetched_at_utc ?? 0,
      };
    }
    ingredients.push({
      ingredientId: copy.ingredient_id,
      name: copy.name,
      barcode: copy.barcode,
      amount:
        copy.quantity === null || copy.unit === null
          ? null
          : { quantity: copy.quantity, unit: copy.unit as Unit },
      off,
    });
  }
  return {
    recipeId: row.recipe_id ?? '',
    finalWeightG: row.recipe_final_weight_g,
    modified: row.modified === 1,
    ingredients,
  };
}

/** Writes the copy rows of a dish (FR-016, research R4). */
async function insertDish(
  tx: SqlExecutor,
  mealItemId: string,
  dish: DishSnapshot,
  newId: () => string,
): Promise<void> {
  for (const [position, line] of dish.ingredients.entries()) {
    const id = newId();
    await tx.run(
      `INSERT INTO meal_item_ingredient
         (id, meal_item_id, ingredient_id, position, name, barcode, quantity, unit)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        mealItemId,
        line.ingredientId,
        position,
        line.name,
        line.barcode,
        line.amount?.quantity ?? null,
        line.amount?.unit ?? null,
      ],
    );
    if (line.off === null) continue;
    await tx.run(
      `INSERT INTO meal_item_ingredient_off (meal_item_ingredient_id, ingredients_text,
         allergens_tags, traces_tags, breakdown_available, fetched_at_utc)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        line.off.ingredientsText,
        line.off.allergens === null ? null : JSON.stringify(line.off.allergens),
        line.off.traces === null ? null : JSON.stringify(line.off.traces),
        line.off.breakdown === null ? 0 : 1,
        line.off.fetchedAtUtc,
      ],
    );
    for (const part of line.off.breakdown ?? []) {
      await tx.run(
        `INSERT INTO meal_item_ingredient_off_part (meal_item_ingredient_id, ${PART_COLUMNS})
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, ...partValues(part)],
      );
    }
  }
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
  newId: () => string,
): Promise<void> {
  for (const [position, item] of items.entries()) {
    const id = newId();
    await tx.run(
      `INSERT INTO meal_item (id, meal_id, position, name, name_normalized, portion, barcode,
         recipe_id, recipe_final_weight_g, modified)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        mealId,
        position,
        item.name,
        item.nameNormalized,
        item.portion,
        item.barcode ?? null,
        item.dish?.recipeId ?? null,
        item.dish?.finalWeightG ?? null,
        item.dish?.modified === true ? 1 : 0,
      ],
    );
    if (item.dish !== undefined) await insertDish(tx, id, item.dish, newId);
  }
}

/** The meal with its foods; dishes come with their copy (FR-016). */
async function readMeal(tx: Pick<SqlExecutor, 'get' | 'all'>, id: string): Promise<Meal | null> {
  const row = await tx.get<MealRow>(`SELECT ${MEAL_COLUMNS} FROM meal WHERE id = ?`, [id]);
  if (row === null) return null;
  const rows = await tx.all<ItemRow>(
    `SELECT ${ITEM_COLUMNS} FROM ${ITEM_FROM} WHERE mi.meal_id = ? ORDER BY mi.position`,
    [id],
  );
  const items: MealItem[] = [];
  for (const itemRow of rows) {
    const item = toItem(itemRow);
    if (itemRow.recipe_id !== null) item.dish = await readDish(tx, itemRow);
    items.push(item);
  }
  return toMeal(row, items);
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
      const meal = {
        id: deps.newId(),
        eatenAt: valid.eatenAt,
        localDate: valid.localDate,
        mealType: valid.mealType,
        notes: valid.notes,
      };

      return db.transaction(async (tx) => {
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
        await insertItems(tx, meal.id, valid.items, deps.newId);
        await rememberNames(tx, valid.items, now);
        return (await readMeal(tx, meal.id)) as Meal;
      });
    },

    get: (id) => readMeal(db, id),

    async update(id, input) {
      const now = deps.now();
      const valid = validateMeal(input, now);
      return db.transaction(async (tx) => {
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
        await insertItems(tx, id, valid.items, deps.newId);
        await rememberNames(tx, valid.items, now);
        await forgetUnusedHiddenSuggestions(tx);
        return (await readMeal(tx, id)) as Meal;
      });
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
        `SELECT ${ITEM_COLUMNS} FROM ${ITEM_FROM} JOIN meal m ON m.id = mi.meal_id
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
