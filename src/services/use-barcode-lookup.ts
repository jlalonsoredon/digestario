import { router } from 'expo-router';
import { useMemo } from 'react';

import { appOffClient } from '@/network/app-off-client';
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
      resolveBarcode: async (code: string) => {
        // What is on the device first: the notice is shown only when a lookup is needed.
        const local = await resolver.resolve(code, { allowNetwork: false });
        if (local.source !== null) return { name: local.name };
        if (!(await gate.allowNetwork())) return { name: null };
        const remote = await resolver.resolve(code, { allowNetwork: true });
        return { name: remote.name };
      },
    };
  }, [appState, offProducts, barcodeNames]);
}
