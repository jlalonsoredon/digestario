import { DomainError } from '@/domain/errors';
import { normalizeFoodName } from '@/domain/food-name';
import { validateIngredientRef, type ValidIngredientRef } from '@/domain/recipe';
import type { Instant } from '@/domain/time';

import type { SqlDriver, SqlExecutor } from '../sql-driver';
import { rememberBarcodeName } from './remember-barcode-name';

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
  /**
   * Changes the name in every recipe, never in past meals (FR-010). With a code, the name
   * becomes mine for that code (FR-009, research R6).
   */
  rename(id: string, name: string): Promise<void>;
}

type CatalogRow = { id: string; name: string; barcode: string | null };

type IdDeps = { newId: () => string; now: () => Instant };

async function insertIngredient(
  tx: SqlExecutor,
  deps: IdDeps,
  name: string,
  normalized: string,
  barcode: string | null,
) {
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

/**
 * The catalog id for a recipe or dish ingredient, created if needed (FR-007, FR-009, R6).
 * Inside the caller's transaction; `ref` already validated.
 */
export async function findOrCreateIngredient(
  tx: SqlExecutor,
  ref: ValidIngredientRef,
  deps: IdDeps,
): Promise<string> {
  if (ref.kind === 'existing') {
    const row = await tx.get<{ id: string }>('SELECT id FROM ingredient WHERE id = ?', [ref.id]);
    if (row === null) throw new Error('Ingredient not found');
    return row.id;
  }

  if (ref.barcode !== undefined) {
    // One ingredient per code, active or not; using it again reactivates it.
    const row = await tx.get<{ id: string }>('SELECT id FROM ingredient WHERE barcode = ?', [
      ref.barcode,
    ]);
    // The name given to the code is mine, as in meals (spec 3 Edge Cases, FR-009).
    const named = { barcode: ref.barcode, name: ref.name, nameNormalized: ref.nameNormalized };
    if (row === null) {
      const id = await insertIngredient(tx, deps, ref.name, ref.nameNormalized, ref.barcode);
      await rememberBarcodeName(tx, named, deps.now());
      return id;
    }
    await rememberBarcodeName(tx, named, deps.now());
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
  return row?.id ?? insertIngredient(tx, deps, ref.name, ref.nameNormalized, null);
}

export function createIngredientRepository(
  db: SqlDriver,
  deps: { newId: () => string; now: () => Instant },
): IngredientRepository {
  return {
    findOrCreate: (tx, ref) => findOrCreateIngredient(tx, ref, deps),

    async rename(id, name) {
      const valid = validateIngredientRef({ kind: 'new', name });
      if (valid.kind !== 'new') return;
      await db.transaction(async (tx) => {
        const row = await tx.get<{ barcode: string | null }>(
          'SELECT barcode FROM ingredient WHERE id = ?',
          [id],
        );
        if (row === null) throw new Error('Ingredient not found');
        if (row.barcode === null) {
          const taken = await tx.get<{ id: string }>(
            `SELECT id FROM ingredient
             WHERE name_normalized = ? AND barcode IS NULL AND archived_at_utc IS NULL AND id <> ?`,
            [valid.nameNormalized, id],
          );
          if (taken !== null) throw new DomainError('ingredient.nameTaken');
        }
        const now = deps.now();
        await tx.run(
          'UPDATE ingredient SET name = ?, name_normalized = ?, updated_at_utc = ? WHERE id = ?',
          [valid.name, valid.nameNormalized, now, id],
        );
        if (row.barcode !== null) {
          await tx.run(
            `INSERT INTO barcode_name (barcode, name, updated_at_utc) VALUES (?, ?, ?)
             ON CONFLICT(barcode) DO UPDATE SET name = excluded.name,
               updated_at_utc = excluded.updated_at_utc`,
            [row.barcode, valid.name, now],
          );
        }
      });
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
