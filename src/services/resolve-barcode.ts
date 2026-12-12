import { proposedOffName } from '@/domain/product-name';
import type { LookupResult } from '@/network/off-client';
import type { BarcodeNameRepository } from '@/storage/repositories/barcode-name-repository';
import type { OffProductRepository } from '@/storage/repositories/off-product-repository';

export interface Resolution {
  /** Name to propose for the food; null when the user has to type it. */
  name: string | null;
  source: 'user' | 'off' | null;
  /** Present only when Open Food Facts was asked. */
  lookup?: LookupResult;
}

export interface BarcodeResolver {
  resolve(barcode: string, options: { allowNetwork: boolean }): Promise<Resolution>;
}

/** My name → saved product → Open Food Facts, if allowed (spec 2, FR-011). */
export function createBarcodeResolver(deps: {
  offProducts: OffProductRepository;
  barcodeNames: BarcodeNameRepository;
  lookup: (barcode: string) => Promise<LookupResult>;
}): BarcodeResolver {
  return {
    async resolve(barcode, { allowNetwork }) {
      const mine = await deps.barcodeNames.get(barcode);
      if (mine !== null) return { name: mine, source: 'user' };

      const saved = await deps.offProducts.get(barcode);
      if (saved !== null) return { name: proposedOffName(saved), source: 'off' };

      if (!allowNetwork) return { name: null, source: null };

      const lookup = await deps.lookup(barcode);
      if (lookup.kind !== 'found') return { name: null, source: null, lookup };
      await deps.offProducts.save(lookup.product);
      return { name: proposedOffName(lookup.product), source: 'off', lookup };
    },
  };
}
