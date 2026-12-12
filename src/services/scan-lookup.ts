import type { OffProduct } from '@/domain/off-product';
import { proposedOffName } from '@/domain/product-name';
import type { LookupResult } from '@/network/off-client';
import type { BarcodeNameRepository } from '@/storage/repositories/barcode-name-repository';
import type { OffProductRepository } from '@/storage/repositories/off-product-repository';

import { createBarcodeResolver } from './resolve-barcode';

/** What the result panel shows for a code (spec 2, FR-036; contracts/scanner.md). */
export type ScanOutcome =
  | { kind: 'mine'; name: string; product: OffProduct | null }
  | { kind: 'found'; name: string | null; product: OffProduct }
  | { kind: 'not_found' }
  | { kind: 'failed'; reason: 'network' | 'timeout' | 'server' }
  | { kind: 'disabled' };

export interface ScanLookup {
  /** One attempt: what is on the device first, then the notice and one lookup (FR-011, FR-019). */
  lookup(code: string): Promise<ScanOutcome>;
}

export function createScanLookup(deps: {
  offProducts: OffProductRepository;
  barcodeNames: BarcodeNameRepository;
  lookup: (code: string) => Promise<LookupResult>;
  /** The lookup gate: asks the notice if never answered (FR-017, FR-018). */
  allowNetwork: () => Promise<boolean>;
}): ScanLookup {
  const resolver = createBarcodeResolver(deps);
  return {
    async lookup(code) {
      const local = await resolver.resolve(code, { allowNetwork: false });
      if (local.source === 'user') {
        return { kind: 'mine', name: local.name ?? '', product: await deps.offProducts.get(code) };
      }
      if (local.source !== 'off' && !(await deps.allowNetwork())) return { kind: 'disabled' };

      const resolved =
        local.source === 'off' ? local : await resolver.resolve(code, { allowNetwork: true });
      const lookup = resolved.lookup;
      if (lookup !== undefined && lookup.kind !== 'found') {
        return lookup.kind === 'not_found'
          ? { kind: 'not_found' }
          : { kind: 'failed', reason: lookup.reason };
      }
      const product = await deps.offProducts.get(code);
      if (product === null) return { kind: 'failed', reason: 'server' };
      return { kind: 'found', name: proposedOffName(product), product };
    },
  };
}
