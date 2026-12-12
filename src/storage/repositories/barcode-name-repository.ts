import type { SqlDriver } from '../sql-driver';

export interface BarcodeNameRepository {
  get(barcode: string): Promise<string | null>;
}

/**
 * The user's own name for a code (FR-014). Written only by MealRepository when a meal is
 * saved, so every name comes from a saved meal.
 */
export function createBarcodeNameRepository(db: SqlDriver): BarcodeNameRepository {
  return {
    async get(barcode) {
      const row = await db.get<{ name: string }>(
        'SELECT name FROM barcode_name WHERE barcode = ?',
        [barcode],
      );
      return row?.name ?? null;
    },
  };
}
