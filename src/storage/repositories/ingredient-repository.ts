import { normalizeFoodName } from '@/domain/food-name';
import type { ValidIngredientRef } from '@/domain/recipe';
import type { Instant } from '@/domain/time';

import type { SqlDriver, SqlExecutor } from '../sql-driver';

/** A suggestion while typing an ingredient (FR-008, research R7). */
export type IngredientSuggestion =
  | { kind: 'ingredient'; id: string; name: string; barcode?: string }
  | { kind: 'food'; name: string };

export interface IngredientRepository {
  /**
   * Id of the catalog ingredient for `ref`, adding it when it is new (FR-007, FR-009,
   * research R6). Runs inside the caller's transaction.
   */
  findOrCreate(tx: SqlExecutor, ref: ValidIngredientRef): Promise<string>;
  /** Active catalog ingredients (alphabetical), then history foods not in the catalog. */
  search(text: string, limit: number): Promise<IngredientSuggestion[]>;
}

type CatalogRow = { id: string; name: string; barcode: string | null };

export function createIngredientRepository(
  db: SqlDriver,
  deps: { newId: () => string; now: () => Instant },
): IngredientRepository {
  async function insert(tx: SqlExecutor, name: string, normalized: string, barcode: string | null) {
    const id = deps.newId();
    const now = deps.now();
    await tx.run(
      `INSERT INTO ingredient (id, name, name_normalized, barcode, archived_at_utc,
         created_at_utc, updated_at_utc)
       VALUES (?, ?, ?, ?, NULL, ?, ?)`,
      [id, name, normalized, barcode, now, now],
    );
    return id;
  }

  return {
    async findOrCreate(tx, ref) {
      if (ref.kind === 'existing') {
        const row = await tx.get<{ id: string }>('SELECT id FROM ingredient WHERE id = ?', [
          ref.id,
        ]);
        if (row === null) throw new Error('Ingredient not found');
        return row.id;
      }

      if (ref.barcode !== undefined) {
        // One ingredient per code, active or not; using it again reactivates it.
        const row = await tx.get<{ id: string }>('SELECT id FROM ingredient WHERE barcode = ?', [
          ref.barcode,
        ]);
        if (row === null) return insert(tx, ref.name, ref.nameNormalized, ref.barcode);
        await tx.run(
          `UPDATE ingredient SET archived_at_utc = NULL, updated_at_utc = ?
           WHERE id = ? AND archived_at_utc IS NOT NULL`,
          [deps.now(), row.id],
        );
        return row.id;
      }

      const row = await tx.get<{ id: string }>(
        `SELECT id FROM ingredient
         WHERE name_normalized = ? AND barcode IS NULL AND archived_at_utc IS NULL`,
        [ref.nameNormalized],
      );
      return row?.id ?? insert(tx, ref.name, ref.nameNormalized, null);
    },

    async search(text, limit) {
      const needle = normalizeFoodName(text);
      if (needle === '' || limit <= 0) return [];
      // instr() instead of LIKE: % and _ typed by the user are plain characters.
      const catalog = await db.all<CatalogRow>(
        `SELECT id, name, barcode FROM ingredient
         WHERE archived_at_utc IS NULL AND instr(name_normalized, ?) > 0
         ORDER BY name_normalized, name
         LIMIT ?`,
        [needle, limit],
      );
      const suggestions: IngredientSuggestion[] = catalog.map((row) =>
        row.barcode === null
          ? { kind: 'ingredient', id: row.id, name: row.name }
          : { kind: 'ingredient', id: row.id, name: row.name, barcode: row.barcode },
      );
      const remaining = limit - suggestions.length;
      if (remaining <= 0) return suggestions;

      // Same history query as the meal suggestions (spec 1, FR-008, FR-009), without the
      // names that are already active catalog ingredients.
      const history = await db.all<{ name: string }>(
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
             AND NOT EXISTS (
               SELECT 1 FROM ingredient i
               WHERE i.archived_at_utc IS NULL AND i.name_normalized = mi.name_normalized
             )
         )
         WHERE rank = 1
         ORDER BY eaten_at_utc DESC
         LIMIT ?`,
        [needle, remaining],
      );
      return [...suggestions, ...history.map((row) => ({ kind: 'food' as const, name: row.name }))];
    },
  };
}
