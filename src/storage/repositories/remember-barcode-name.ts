import { shouldRememberName } from '@/domain/product-name';
import type { Instant } from '@/domain/time';

import type { SqlExecutor } from '../sql-driver';

/**
 * A name given to a code in a meal or a recipe becomes my name for it unless it is the name
 * already proposed (spec 2, FR-014); the catalog ingredient of that code takes it too
 * (spec 3, FR-009, research R6).
 */
export async function rememberBarcodeName(
  tx: SqlExecutor,
  item: { barcode: string; name: string; nameNormalized: string },
  now: Instant,
): Promise<void> {
  const mine = await tx.get<{ name: string }>('SELECT name FROM barcode_name WHERE barcode = ?', [
    item.barcode,
  ]);
  const off = await tx.get<{ product_name: string | null; product_name_es: string | null }>(
    'SELECT product_name, product_name_es FROM off_product WHERE barcode = ?',
    [item.barcode],
  );
  const product = off && { productName: off.product_name, productNameEs: off.product_name_es };
  if (!shouldRememberName(item.name, product, mine?.name ?? null)) return;
  await tx.run(
    `INSERT INTO barcode_name (barcode, name, updated_at_utc) VALUES (?, ?, ?)
     ON CONFLICT(barcode) DO UPDATE SET name = excluded.name, updated_at_utc = excluded.updated_at_utc`,
    [item.barcode, item.name, now],
  );
  await tx.run(
    `UPDATE ingredient SET name = ?, name_normalized = ?, updated_at_utc = ?
     WHERE barcode = ? AND name <> ?`,
    [item.name, item.nameNormalized, now, item.barcode, item.name],
  );
}
