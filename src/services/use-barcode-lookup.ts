import { router } from 'expo-router';
import { useMemo } from 'react';

import { appOffClient } from '@/network/app-off-client';
import type { BarcodeAnswer } from '@/screens/meal-form';
import type { RefreshResult } from '@/screens/product';
import { useRepositories } from '@/storage/repositories';

import { createLookupGate, type NoticeAnswer } from './lookup-gate';
import { createBarcodeResolver } from './resolve-barcode';
import { createAnswerChannel, scanChannel } from './scan-result';

/** Answer to the lookup notice screen (spec 2, FR-017). */
export const noticeChannel = createAnswerChannel<Exclude<NoticeAnswer, 'dismiss'>>();

/** Scanning and name resolution for the meal form routes (spec 2, FR-001, FR-011, FR-017). */
export function useBarcodeLookup() {
  const { appState, offProducts, barcodeNames } = useRepositories();

  return useMemo(() => {
    const resolver = createBarcodeResolver({
      offProducts,
      barcodeNames,
      lookup: (code) => appOffClient.lookup(code),
    });
    const gate = createLookupGate({
      preferences: appState,
      ask: async () => {
        const request = noticeChannel.request();
        router.push({ pathname: '/lookup-notice', params: { request: request.id } });
        return (await request.result) ?? 'dismiss';
      },
    });

    return {
      scanBarcode: async () => {
        const request = scanChannel.request();
        router.push({ pathname: '/scanner', params: { request: request.id } });
        return request.result;
      },
      resolveBarcode: async (code: string): Promise<BarcodeAnswer> => {
        // What is on the device first: the notice is shown only when a lookup is needed.
        const local = await resolver.resolve(code, { allowNetwork: false });
        if (local.source !== null) return { name: local.name, status: 'found' };
        if (!(await gate.allowNetwork())) return { name: null, status: 'disabled' };
        const remote = await resolver.resolve(code, { allowNetwork: true });
        const kind = remote.lookup?.kind ?? 'failed';
        return { name: remote.name, status: kind };
      },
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
