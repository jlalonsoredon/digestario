import { DomainError } from '@/domain/errors';
import {
  type Amount,
  canDeleteRecipe,
  type RecipeInput,
  type Unit,
  validateRecipe,
  validateRecipeName,
} from '@/domain/recipe';
import type { Instant } from '@/domain/time';

import type { SqlDriver, SqlExecutor } from '../sql-driver';
import type { IngredientRepository } from './ingredient-repository';

/** One ingredient of a saved recipe, with its current catalog name (FR-006). */
export interface RecipeIngredient {
  ingredientId: string;
  name: string;
  barcode: string | null;
  amount: Amount | null;
  /** The catalog ingredient was deactivated (US6). */
  archived: boolean;
}

export interface Recipe {
  id: string;
  name: string;
  finalWeightG: number | null;
  notes: string | null;
  archived: boolean;
  ingredients: RecipeIngredient[];
}

export interface RecipeSummary {
  id: string;
  name: string;
}

export interface RecipeRepository {
  /** FR-002 to FR-007: validates, adds new ingredients to the catalog and stores the recipe. */
  create(input: RecipeInput): Promise<Recipe>;
  /** Replaces the recipe and its ingredients; meals keep their own copy (FR-005). */
  update(id: string, input: RecipeInput): Promise<Recipe>;
  get(id: string): Promise<Recipe | null>;
  /** Active recipes by normalized name. */
  listActive(): Promise<RecipeSummary[]>;
  /** Deactivated recipes by normalized name (US5.2). */
  listArchived(): Promise<RecipeSummary[]>;
  /** FR-011: out of the list and the suggestions; meals keep their copy and link. */
  archive(id: string): Promise<void>;
  /** FR-012: with `newName` when another active recipe has its name. */
  reactivate(id: string, newName?: string): Promise<void>;
  /** Meals that use the recipe (FR-013). */
  usage(id: string): Promise<{ meals: number }>;
  /** FR-013: only deactivated and used by no meal. Cannot be undone. */
  deletePermanently(id: string): Promise<void>;
}

type RecipeRow = {
  id: string;
  name: string;
  final_weight_g: number | null;
  notes: string | null;
  archived_at_utc: number | null;
};

type LineRow = {
  ingredient_id: string;
  name: string;
  barcode: string | null;
  quantity: number | null;
  unit: string | null;
  archived_at_utc: number | null;
};

export function createRecipeRepository(
  db: SqlDriver,
  deps: {
    newId: () => string;
    now: () => Instant;
    ingredients: Pick<IngredientRepository, 'findOrCreate'>;
  },
): RecipeRepository {
  async function read(executor: Pick<SqlExecutor, 'get' | 'all'>, id: string) {
    const row = await executor.get<RecipeRow>(
      'SELECT id, name, final_weight_g, notes, archived_at_utc FROM recipe WHERE id = ?',
      [id],
    );
    if (row === null) return null;
    const lines = await executor.all<LineRow>(
      `SELECT ri.ingredient_id, i.name, i.barcode, ri.quantity, ri.unit, i.archived_at_utc
       FROM recipe_ingredient ri JOIN ingredient i ON i.id = ri.ingredient_id
       WHERE ri.recipe_id = ? ORDER BY ri.position`,
      [id],
    );
    const recipe: Recipe = {
      id: row.id,
      name: row.name,
      finalWeightG: row.final_weight_g,
      notes: row.notes,
      archived: row.archived_at_utc !== null,
      ingredients: lines.map((line) => ({
        ingredientId: line.ingredient_id,
        name: line.name,
        barcode: line.barcode,
        amount:
          line.quantity === null || line.unit === null
            ? null
            : { quantity: line.quantity, unit: line.unit as Unit },
        archived: line.archived_at_utc !== null,
      })),
    };
    return recipe;
  }

  /** FR-003: no other active recipe with the same normalized name. */
  async function ensureNameFree(tx: SqlExecutor, nameNormalized: string, ownId: string | null) {
    const taken = await tx.get<{ id: string }>(
      `SELECT id FROM recipe
       WHERE name_normalized = ? AND archived_at_utc IS NULL AND id IS NOT ?`,
      [nameNormalized, ownId],
    );
    if (taken !== null) throw new DomainError('recipe.nameTaken');
  }

  async function writeLines(
    tx: SqlExecutor,
    recipeId: string,
    valid: ReturnType<typeof validateRecipe>,
  ) {
    await tx.run('DELETE FROM recipe_ingredient WHERE recipe_id = ?', [recipeId]);
    for (const [position, line] of valid.ingredients.entries()) {
      const ingredientId = await deps.ingredients.findOrCreate(tx, line.ingredient);
      await tx.run(
        `INSERT INTO recipe_ingredient (id, recipe_id, ingredient_id, position, quantity, unit)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          deps.newId(),
          recipeId,
          ingredientId,
          position,
          line.amount?.quantity ?? null,
          line.amount?.unit ?? null,
        ],
      );
    }
  }

  async function mustRead(executor: Pick<SqlExecutor, 'get' | 'all'>, id: string) {
    const recipe = await read(executor, id);
    if (recipe === null) throw new Error('Recipe not found');
    return recipe;
  }

  return {
    async create(input) {
      const valid = validateRecipe(input);
      return db.transaction(async (tx) => {
        await ensureNameFree(tx, valid.nameNormalized, null);
        const id = deps.newId();
        const now = deps.now();
        await tx.run(
          `INSERT INTO recipe (id, name, name_normalized, final_weight_g, notes, archived_at_utc,
             created_at_utc, updated_at_utc)
           VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
          [id, valid.name, valid.nameNormalized, valid.finalWeightG, valid.notes, now, now],
        );
        await writeLines(tx, id, valid);
        return mustRead(tx, id);
      });
    },

    async update(id, input) {
      const valid = validateRecipe(input);
      return db.transaction(async (tx) => {
        if ((await mustRead(tx, id)).archived) throw new DomainError('recipe.archived');
        await ensureNameFree(tx, valid.nameNormalized, id);
        await tx.run(
          `UPDATE recipe SET name = ?, name_normalized = ?, final_weight_g = ?, notes = ?,
             updated_at_utc = ?
           WHERE id = ?`,
          [valid.name, valid.nameNormalized, valid.finalWeightG, valid.notes, deps.now(), id],
        );
        await writeLines(tx, id, valid);
        return mustRead(tx, id);
      });
    },

    get: (id) => read(db, id),

    async listActive() {
      return db.all<{ id: string; name: string }>(
        `SELECT id, name FROM recipe WHERE archived_at_utc IS NULL
         ORDER BY name_normalized, name`,
      );
    },

    async listArchived() {
      return db.all<{ id: string; name: string }>(
        `SELECT id, name FROM recipe WHERE archived_at_utc IS NOT NULL
         ORDER BY name_normalized, name`,
      );
    },

    async archive(id) {
      const now = deps.now();
      await db.run(
        `UPDATE recipe SET archived_at_utc = ?, updated_at_utc = ?
         WHERE id = ? AND archived_at_utc IS NULL`,
        [now, now, id],
      );
    },

    async reactivate(id, newName) {
      await db.transaction(async (tx) => {
        const recipe = await mustRead(tx, id);
        const { name, nameNormalized } = validateRecipeName(newName ?? recipe.name);
        await ensureNameFree(tx, nameNormalized, id);
        await tx.run(
          `UPDATE recipe SET name = ?, name_normalized = ?, archived_at_utc = NULL,
             updated_at_utc = ?
           WHERE id = ?`,
          [name, nameNormalized, deps.now(), id],
        );
      });
    },

    async usage(id) {
      const row = await db.get<{ meals: number }>(
        'SELECT COUNT(DISTINCT meal_id) AS meals FROM meal_item WHERE recipe_id = ?',
        [id],
      );
      return { meals: row?.meals ?? 0 };
    },

    async deletePermanently(id) {
      await db.transaction(async (tx) => {
        const recipe = await mustRead(tx, id);
        const used = await tx.get<{ n: number }>(
          'SELECT COUNT(*) AS n FROM meal_item WHERE recipe_id = ?',
          [id],
        );
        if (!canDeleteRecipe({ archived: recipe.archived, meals: used?.n ?? 0 })) {
          throw new DomainError(recipe.archived ? 'recipe.inUse' : 'recipe.notArchived');
        }
        await tx.run('DELETE FROM recipe_ingredient WHERE recipe_id = ?', [id]);
        await tx.run('DELETE FROM recipe WHERE id = ?', [id]);
      });
    },
  };
}
