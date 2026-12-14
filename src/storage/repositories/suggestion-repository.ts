import { normalizeFoodName } from '@/domain/food-name';

import type { SqlDriver } from '../sql-driver';

/** A suggestion for a food of a meal (spec 3, FR-015). */
export type MealSuggestion =
  { kind: 'recipe'; id: string; name: string } | { kind: 'food'; name: string };

export interface SuggestionRepository {
  /** Foods from the user's own history containing the text (FR-008, FR-009). */
  search(text: string, limit: number): Promise<string[]>;
  /**
   * Spec 3, FR-015, research R7: active recipes (by name) first, then history foods that are not
   * the name of an active recipe, within one limit.
   */
  searchForMeal(text: string, limit: number): Promise<MealSuggestion[]>;
  /** Stops suggesting a food; the records that use it are not changed (FR-010). */
  hide(name: string): Promise<void>;
}

export function createSuggestionRepository(
  db: SqlDriver,
  deps: { now: () => number } = { now: () => Date.now() },
): SuggestionRepository {
  async function searchHistory(needle: string, limit: number, skipRecipes: boolean) {
    // instr() instead of LIKE: % and _ typed by the user are plain characters.
    // One row per normalized name, with the spelling of its most recent use.
    const rows = await db.all<{ name: string }>(
      `SELECT name FROM (
         SELECT mi.name, m.eaten_at_utc,
                ROW_NUMBER() OVER (
                  PARTITION BY mi.name_normalized
                  ORDER BY m.eaten_at_utc DESC, m.created_at_utc DESC, mi.position
                ) AS rank
         FROM meal_item mi JOIN meal m ON m.id = mi.meal_id
         WHERE instr(mi.name_normalized, ?) > 0
           AND NOT EXISTS (
             SELECT 1 FROM hidden_food_suggestion h WHERE h.name_normalized = mi.name_normalized
           )
           AND (? = 0 OR NOT EXISTS (
             SELECT 1 FROM recipe r
             WHERE r.archived_at_utc IS NULL AND r.name_normalized = mi.name_normalized
           ))
       )
       WHERE rank = 1
       ORDER BY eaten_at_utc DESC
       LIMIT ?`,
      [needle, skipRecipes ? 1 : 0, limit],
    );
    return rows.map((row) => row.name);
  }

  return {
    async searchForMeal(text, limit) {
      const needle = normalizeFoodName(text);
      if (needle === '' || limit <= 0) return [];
      const recipes = await db.all<{ id: string; name: string }>(
        `SELECT id, name FROM recipe
         WHERE archived_at_utc IS NULL AND instr(name_normalized, ?) > 0
         ORDER BY name_normalized, name
         LIMIT ?`,
        [needle, limit],
      );
      const found: MealSuggestion[] = recipes.map((row) => ({
        kind: 'recipe',
        id: row.id,
        name: row.name,
      }));
      const remaining = limit - found.length;
      if (remaining <= 0) return found;
      const foods = await searchHistory(needle, remaining, true);
      return [...found, ...foods.map((name) => ({ kind: 'food' as const, name }))];
    },

    async search(text, limit) {
      const needle = normalizeFoodName(text);
      if (needle === '') return [];
      return searchHistory(needle, limit, false);
    },

    async hide(name) {
      const normalized = normalizeFoodName(name);
      if (normalized === '') return;
      await db.run(
        `INSERT INTO hidden_food_suggestion (name_normalized, hidden_at_utc) VALUES (?, ?)
         ON CONFLICT(name_normalized) DO NOTHING`,
        [normalized, deps.now()],
      );
    },
  };
}
