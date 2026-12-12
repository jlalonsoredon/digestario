import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScannerScreen } from '@/screens/scanner';
import { ManualEntryScreen } from '@/screens/scanner/manual-entry';
import { scanChannel } from '@/services/scan-result';

/** Opened by a meal form: scans or takes a typed code and hands it back via `scanChannel`. */
export default function ScannerRoute() {
  const { request } = useLocalSearchParams<{ request: string }>();
  const [typing, setTyping] = useState(false);

  // Leaving by any way (back gesture included) answers "no code"; after a code it does nothing.
  useEffect(() => () => scanChannel.cancel(request), [request]);

  function deliver(code: string) {
    scanChannel.deliver(request, code);
    router.back();
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      {typing ? (
        <ManualEntryScreen onCode={deliver} onBack={() => setTyping(false)} />
      ) : (
        <ScannerScreen
          onCode={deliver}
          onTypeCode={() => setTyping(true)}
          onCancel={() => router.back()}
        />
      )}
    </SafeAreaView>
  );
}
