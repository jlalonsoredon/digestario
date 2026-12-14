import type { OffIngredientPart } from '@/domain/off-ingredients';
import type { OffProduct, OffProductData } from '@/domain/off-product';
import type { Instant } from '@/domain/time';

import type { SqlDriver, SqlExecutor } from '../sql-driver';

export interface OffProductRepository {
  get(barcode: string): Promise<OffProduct | null>;
  /**
   * Inserts or replaces the product; never expires (FR-024). With `breakdown` (spec 3) it also
   * marks the ingredients as requested and replaces the breakdown; without it, both are kept.
   */
  save(product: OffProductData): Promise<void>;
  /** Spec 3, research R3: null when the product is not saved. */
  getBreakdown(barcode: string): Promise<OffBreakdown | null>;
}

export interface OffBreakdown {
  /** False for products saved before spec 3: their ingredients were never asked for. */
  requested: boolean;
  /** Null = no breakdown (not requested, or Open Food Facts gives none). */
  parts: OffIngredientPart[] | null;
}

type PartRow = {
  position: number;
  parent_position: number | null;
  depth: number;
  off_id: string | null;
  text: string | null;
  percent_estimate: number | null;
  in_taxonomy: number | null;
};

export const PART_COLUMNS =
  'position, parent_position, depth, off_id, text, percent_estimate, in_taxonomy';

export function toPart(row: PartRow): OffIngredientPart {
  return {
    position: row.position,
    parentPosition: row.parent_position,
    depth: row.depth,
    offId: row.off_id,
    text: row.text,
    percentEstimate: row.percent_estimate,
    inTaxonomy: row.in_taxonomy === null ? null : row.in_taxonomy === 1,
  };
}

export function partValues(part: OffIngredientPart): (string | number | null)[] {
  return [
    part.position,
    part.parentPosition,
    part.depth,
    part.offId,
    part.text,
    part.percentEstimate,
    part.inTaxonomy === null ? null : part.inTaxonomy ? 1 : 0,
  ];
}

async function replaceBreakdown(
  tx: SqlExecutor,
  barcode: string,
  parts: OffIngredientPart[] | null,
): Promise<void> {
  await tx.run('DELETE FROM off_product_ingredient WHERE barcode = ?', [barcode]);
  for (const part of parts ?? []) {
    await tx.run(
      `INSERT INTO off_product_ingredient (barcode, ${PART_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [barcode, ...partValues(part)],
    );
  }
  await tx.run('UPDATE off_product SET ingredients_requested = 1 WHERE barcode = ?', [barcode]);
}

type Row = {
  barcode: string;
  product_name: string | null;
  product_name_es: string | null;
  brands: string | null;
  quantity: string | null;
  ingredients_text: string | null;
  allergens_tags: string | null;
  traces_tags: string | null;
  fetched_at_utc: number;
};

function parseTags(json: string | null): string[] | null {
  if (json === null) return null;
  const value: unknown = JSON.parse(json);
  return Array.isArray(value)
    ? value.filter((tag): tag is string => typeof tag === 'string')
    : null;
}

/** Open Food Facts data, kept apart from the user's own records (constitution, ODbL). */
export function createOffProductRepository(
  db: SqlDriver,
  deps: { now: () => Instant },
): OffProductRepository {
  return {
    async get(barcode) {
      const row = await db.get<Row>(
        `SELECT barcode, product_name, product_name_es, brands, quantity, ingredients_text,
           allergens_tags, traces_tags, fetched_at_utc
         FROM off_product WHERE barcode = ?`,
        [barcode],
      );
      if (row === null) return null;
      return {
        barcode: row.barcode,
        productName: row.product_name,
        productNameEs: row.product_name_es,
        brands: row.brands,
        quantity: row.quantity,
        ingredientsText: row.ingredients_text,
        allergens: parseTags(row.allergens_tags),
        traces: parseTags(row.traces_tags),
        fetchedAtUtc: row.fetched_at_utc,
      };
    },
    async getBreakdown(barcode) {
      const row = await db.get<{ ingredients_requested: number }>(
        'SELECT ingredients_requested FROM off_product WHERE barcode = ?',
        [barcode],
      );
      if (row === null) return null;
      const parts = await db.all<PartRow>(
        `SELECT ${PART_COLUMNS} FROM off_product_ingredient WHERE barcode = ? ORDER BY position`,
        [barcode],
      );
      return {
        requested: row.ingredients_requested === 1,
        parts: parts.length === 0 ? null : parts.map(toPart),
      };
    },
    async save(product) {
      await db.transaction(async (tx) => {
        await tx.run(
          `INSERT INTO off_product (barcode, product_name, product_name_es, brands, quantity,
           ingredients_text, allergens_tags, traces_tags, fetched_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(barcode) DO UPDATE SET
           product_name = excluded.product_name,
           product_name_es = excluded.product_name_es,
           brands = excluded.brands,
           quantity = excluded.quantity,
           ingredients_text = excluded.ingredients_text,
           allergens_tags = excluded.allergens_tags,
           traces_tags = excluded.traces_tags,
           fetched_at_utc = excluded.fetched_at_utc`,
          [
            product.barcode,
            product.productName,
            product.productNameEs,
            product.brands,
            product.quantity,
            product.ingredientsText,
            product.allergens === null ? null : JSON.stringify(product.allergens),
            product.traces === null ? null : JSON.stringify(product.traces),
            deps.now(),
          ],
        );
        if (product.breakdown !== undefined) {
          await replaceBreakdown(tx, product.barcode, product.breakdown);
        }
      });
    },
  };
}
