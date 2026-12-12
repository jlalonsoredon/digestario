import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScannerScreen } from '@/screens/scanner';
import { scanChannel } from '@/services/scan-result';

/** Opened by a meal form; hands the code back through `scanChannel`. */
export default function ScannerRoute() {
  const { request } = useLocalSearchParams<{ request: string }>();

  // Leaving by any way (back gesture included) answers "no code"; after a code it does nothing.
  useEffect(() => () => scanChannel.cancel(request), [request]);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScannerScreen
        onCode={(code) => {
          scanChannel.deliver(request, code);
          router.back();
        }}
        // Typing the code gets its own screen in phase 5 (US2); until then it closes the scanner.
        onTypeCode={() => router.back()}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}
