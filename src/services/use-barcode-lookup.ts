import { router } from 'expo-router';
import { useMemo } from 'react';

import { appOffClient } from '@/network/app-off-client';
import type { RefreshResult } from '@/screens/product';
import { useRepositories } from '@/storage/repositories';

import { createEnsureBreakdown } from './ensure-breakdown';
import { createLookupGate, type NoticeAnswer } from './lookup-gate';
import { createScanLookup } from './scan-lookup';
import { createAnswerChannel, scanChannel, type ScanTarget } from './scan-result';

/** Answer to the lookup notice screen (spec 2, FR-017). */
export const noticeChannel = createAnswerChannel<Exclude<NoticeAnswer, 'dismiss'>>();

/** Scanning and name resolution for the meal form routes (spec 2, FR-001, FR-011, FR-017). */
export function useBarcodeLookup() {
  const { appState, offProducts, barcodeNames } = useRepositories();

  return useMemo(() => {
    const gate = createLookupGate({
      preferences: appState,
      ask: async () => {
        const request = noticeChannel.request();
        router.push({ pathname: '/lookup-notice', params: { request: request.id } });
        return (await request.result) ?? 'dismiss';
      },
    });

    const scan = createScanLookup({
      offProducts,
      barcodeNames,
      lookup: (code) => appOffClient.lookup(code),
      allowNetwork: () => gate.allowNetwork(),
    });

    return {
      /** For the scanner's result panel (US7, FR-036). */
      lookupForPanel: (code: string) => scan.lookup(code),
      scanBarcode: async (target: ScanTarget = 'meal') => {
        const request = scanChannel.request();
        router.push({ pathname: '/scanner', params: { request: request.id, target } });
        return request.result;
      },
      /** Breakdown of a product added to a recipe (spec 3, FR-026, FR-027). */
      ensureBreakdown: createEnsureBreakdown({
        offProducts,
        client: appOffClient,
        allowNetwork: () => gate.allowNetwork(),
      }),
      /** "Actualizar datos": asks again even if the product is saved (FR-024, FR-029). */
      refreshProduct: async (code: string): Promise<RefreshResult> => {
        if (!(await gate.allowNetwork())) return { status: 'disabled' };
        const result = await appOffClient.lookup(code);
        if (result.kind !== 'found') return { status: result.kind };
        await offProducts.save(result.product);
        const saved = await offProducts.get(code);
        return saved === null ? { status: 'failed' } : { status: 'updated', product: saved };
      },
    };
  }, [appState, offProducts, barcodeNames]);
}
