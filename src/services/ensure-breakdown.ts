import type { OffIngredientPart } from '@/domain/off-ingredients';
import type { OffProduct } from '@/domain/off-product';
import type { OffClient } from '@/network/off-client';
import type { OffProductRepository } from '@/storage/repositories/off-product-repository';

export type BreakdownResult =
  /** No saved product data for the code: only "Volver a consultar" looks it up (research R3). */
  | { status: 'missing' }
  /** `parts` null = Open Food Facts gives no breakdown ("Desglose no disponible"). */
  | { status: 'available'; product: OffProduct; parts: OffIngredientPart[] | null }
  /** Lookups are not allowed: no connection was made. null = no saved product data. */
  | { status: 'unavailable'; product: OffProduct | null }
  | {
      status: 'failed';
      product: OffProduct | null;
      reason: 'network' | 'timeout' | 'server' | 'not_found';
    };

export type EnsureBreakdown = (
  barcode: string,
  /** `force`: "Volver a consultar". `offline`: only what is saved, never a connection. */
  options?: { force?: boolean; offline?: boolean },
) => Promise<BreakdownResult>;

/**
 * Spec 3, FR-026 and FR-027: when a saved product is added to a recipe or a dish, its
 * structured ingredients are looked up once if they were never requested (data saved before
 * spec 3) and lookups are allowed. `force` is "Volver a consultar". Never retries.
 */
export function createEnsureBreakdown(deps: {
  offProducts: Pick<OffProductRepository, 'get' | 'getBreakdown' | 'save'>;
  client: OffClient;
  /** The lookup gate (spec 2, FR-017, FR-018); only asked when a lookup is needed. */
  allowNetwork: () => Promise<boolean>;
}): EnsureBreakdown {
  return async (barcode, options = {}) => {
    const product = await deps.offProducts.get(barcode);
    const saved = await deps.offProducts.getBreakdown(barcode);
    const known = product !== null && saved !== null;
    if (!known && options.force !== true) return { status: 'missing' };

    if (known && saved.requested && options.force !== true) {
      return { status: 'available', product, parts: saved.parts };
    }
    // Opening a saved recipe shows what is stored; only adding a product may look it up.
    if (options.offline === true) return { status: 'unavailable', product };
    if (!(await deps.allowNetwork())) return { status: 'unavailable', product };

    const result = await deps.client.lookup(barcode);
    if (result.kind === 'not_found') return { status: 'failed', product, reason: 'not_found' };
    if (result.kind === 'failed') return { status: 'failed', product, reason: result.reason };

    await deps.offProducts.save(result.product);
    const updated = await deps.offProducts.get(barcode);
    if (updated === null) return { status: 'failed', product, reason: 'server' };
    return { status: 'available', product: updated, parts: result.product.breakdown ?? null };
  };
}
