import type { OffIngredientPart } from '@/domain/off-ingredients';
import type { OffProduct } from '@/domain/off-product';
import type { OffClient } from '@/network/off-client';
import type { OffProductRepository } from '@/storage/repositories/off-product-repository';

export type BreakdownResult =
  /** No saved product data for the code: nothing to complete, no lookup (research R3). */
  | { status: 'none' }
  /** `parts` null = Open Food Facts gives no breakdown ("Desglose no disponible"). */
  | { status: 'available'; product: OffProduct; parts: OffIngredientPart[] | null }
  /** Never requested and lookups are not allowed: no connection was made. */
  | { status: 'unavailable'; product: OffProduct }
  | {
      status: 'failed';
      product: OffProduct;
      reason: 'network' | 'timeout' | 'server' | 'not_found';
    };

export type EnsureBreakdown = (
  barcode: string,
  options?: { force?: boolean },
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
    if (product === null || saved === null) return { status: 'none' };

    if (saved.requested && options.force !== true) {
      return { status: 'available', product, parts: saved.parts };
    }
    if (!(await deps.allowNetwork())) return { status: 'unavailable', product };

    const result = await deps.client.lookup(barcode);
    if (result.kind === 'not_found') return { status: 'failed', product, reason: 'not_found' };
    if (result.kind === 'failed') return { status: 'failed', product, reason: result.reason };

    await deps.offProducts.save(result.product);
    const updated = (await deps.offProducts.get(barcode)) ?? product;
    return { status: 'available', product: updated, parts: result.product.breakdown ?? null };
  };
}
