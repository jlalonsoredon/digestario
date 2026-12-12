import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScannerScreen } from '@/screens/scanner';
import { type ScanAnswer, scanChannel } from '@/services/scan-result';
import { useBarcodeLookup } from '@/services/use-barcode-lookup';

/**
 * Opened by a meal form: reads or takes a typed code, looks it up for the panel and hands the
 * chosen answer back via `scanChannel` (spec 2, US7).
 */
export default function ScannerRoute() {
  const { request } = useLocalSearchParams<{ request: string }>();
  const { lookupForPanel } = useBarcodeLookup();
  const insets = useSafeAreaInsets();

  // Leaving by any way (back gesture included) answers "nothing"; after an answer it does nothing.
  useEffect(() => () => scanChannel.cancel(request), [request]);

  function deliver(answer: ScanAnswer) {
    scanChannel.deliver(request, answer);
    router.back();
  }

  return (
    <ScannerScreen
      lookup={lookupForPanel}
      onAdd={deliver}
      onCancel={() => router.back()}
      insets={{ top: insets.top, bottom: insets.bottom }}
    />
  );
}
