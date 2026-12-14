import { DomainError } from '@/domain/errors';
import { normalizeFoodName } from '@/domain/food-name';
import {
  canDeleteIngredient,
  validateIngredientRef,
  type ValidIngredientRef,
} from '@/domain/recipe';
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
  /** By name, with how many active recipes use each (US6.1). */
  listActive(): Promise<CatalogEntry[]>;
  listArchived(): Promise<CatalogEntry[]>;
  /** FR-011: out of the suggestions; recipes keep it, marked "desactivado". */
  archive(id: string): Promise<void>;
  /** FR-012: with `newName` when another active typed ingredient has its name. */
  reactivate(id: string, newName?: string): Promise<void>;
  /** Recipes (names, active or not) and meals that use it (FR-013). */
  usage(id: string): Promise<{ recipes: string[]; meals: number }>;
  /** FR-013: only deactivated and used by no recipe and no meal. Cannot be undone. */
  deletePermanently(id: string): Promise<void>;
}

/** An ingredient of the catalog screen. */
export type CatalogEntry = {
  id: string;
  name: string;
  /** Active recipes that use it. */
  recipes: number;
};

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
  type Row = {
    name: string;
    name_normalized: string;
    barcode: string | null;
    archived_at_utc: number | null;
  };

  async function mustGet(tx: SqlExecutor, id: string): Promise<Row> {
    const row = await tx.get<Row>(
      'SELECT name, name_normalized, barcode, archived_at_utc FROM ingredient WHERE id = ?',
      [id],
    );
    if (row === null) throw new Error('Ingredient not found');
    return row;
  }

  /** Typed ingredients have unique active names; products are told apart by their code. */
  async function ensureNameFree(tx: SqlExecutor, nameNormalized: string, ownId: string) {
    const taken = await tx.get<{ id: string }>(
      `SELECT id FROM ingredient
       WHERE name_normalized = ? AND barcode IS NULL AND archived_at_utc IS NULL AND id <> ?`,
      [nameNormalized, ownId],
    );
    if (taken !== null) throw new DomainError('ingredient.nameTaken');
  }

  async function renameIn(tx: SqlExecutor, id: string, name: string) {
    const valid = validateIngredientRef({ kind: 'new', name });
    if (valid.kind !== 'new') return;
    const row = await mustGet(tx, id);
    if (row.barcode === null) await ensureNameFree(tx, valid.nameNormalized, id);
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
  }

  async function listWithRecipes(archived: boolean): Promise<CatalogEntry[]> {
    return db.all<CatalogEntry>(
      `SELECT i.id, i.name,
              (SELECT COUNT(DISTINCT ri.recipe_id)
               FROM recipe_ingredient ri JOIN recipe r ON r.id = ri.recipe_id
               WHERE ri.ingredient_id = i.id AND r.archived_at_utc IS NULL) AS recipes
       FROM ingredient i
       WHERE (i.archived_at_utc IS NOT NULL) = ?
       ORDER BY i.name_normalized, i.name`,
      [archived ? 1 : 0],
    );
  }

  async function usageIn(executor: Pick<SqlExecutor, 'get' | 'all'>, id: string) {
    const recipes = await executor.all<{ name: string }>(
      `SELECT DISTINCT r.name, r.name_normalized
       FROM recipe_ingredient ri JOIN recipe r ON r.id = ri.recipe_id
       WHERE ri.ingredient_id = ?
       ORDER BY r.name_normalized, r.name`,
      [id],
    );
    const meals = await executor.get<{ n: number }>(
      `SELECT COUNT(DISTINCT mi.meal_id) AS n
       FROM meal_item_ingredient mii JOIN meal_item mi ON mi.id = mii.meal_item_id
       WHERE mii.ingredient_id = ?`,
      [id],
    );
    return { recipes: recipes.map((row) => row.name), meals: meals?.n ?? 0 };
  }

  return {
    findOrCreate: (tx, ref) => findOrCreateIngredient(tx, ref, deps),

    async rename(id, name) {
      await db.transaction((tx) => renameIn(tx, id, name));
    },

    async listActive() {
      return listWithRecipes(false);
    },

    async listArchived() {
      return listWithRecipes(true);
    },

    async archive(id) {
      const now = deps.now();
      await db.run(
        `UPDATE ingredient SET archived_at_utc = ?, updated_at_utc = ?
         WHERE id = ? AND archived_at_utc IS NULL`,
        [now, now, id],
      );
    },

    async reactivate(id, newName) {
      await db.transaction(async (tx) => {
        const row = await mustGet(tx, id);
        if (newName !== undefined) await renameIn(tx, id, newName);
        else if (row.barcode === null) await ensureNameFree(tx, row.name_normalized, id);
        await tx.run(
          'UPDATE ingredient SET archived_at_utc = NULL, updated_at_utc = ? WHERE id = ?',
          [deps.now(), id],
        );
      });
    },

    usage: (id) => usageIn(db, id),

    async deletePermanently(id) {
      await db.transaction(async (tx) => {
        const row = await mustGet(tx, id);
        const used = await usageIn(tx, id);
        const archived = row.archived_at_utc !== null;
        if (!canDeleteIngredient({ archived, recipes: used.recipes.length, meals: used.meals })) {
          throw new DomainError(archived ? 'ingredient.inUse' : 'ingredient.notArchived');
        }
        await tx.run('DELETE FROM ingredient WHERE id = ?', [id]);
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
