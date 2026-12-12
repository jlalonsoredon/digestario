import type { OffProduct, OffProductData } from '@/domain/off-product';
import type { Instant } from '@/domain/time';

import type { SqlDriver } from '../sql-driver';

export interface OffProductRepository {
  get(barcode: string): Promise<OffProduct | null>;
  /** Inserts or replaces the product; never expires (FR-024). */
  save(product: OffProductData): Promise<void>;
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
      const row = await db.get<Row>('SELECT * FROM off_product WHERE barcode = ?', [barcode]);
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
    async save(product) {
      await db.run(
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
    },
  };
}
