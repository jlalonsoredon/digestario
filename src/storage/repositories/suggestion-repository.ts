import { normalizeFoodName } from '@/domain/food-name';

import type { SqlDriver } from '../sql-driver';

export interface SuggestionRepository {
  /** Foods from the user's own history containing the text (FR-008, FR-009). */
  search(text: string, limit: number): Promise<string[]>;
}

export function createSuggestionRepository(db: SqlDriver): SuggestionRepository {
  return {
    async search(text, limit) {
      const needle = normalizeFoodName(text);
      if (needle === '') return [];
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
         )
         WHERE rank = 1
         ORDER BY eaten_at_utc DESC
         LIMIT ?`,
        [needle, limit],
      );
      return rows.map((row) => row.name);
    },
  };
}
