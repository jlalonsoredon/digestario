import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LookupNoticeScreen } from '@/screens/lookup-notice';
import { noticeChannel } from '@/services/use-barcode-lookup';

/** Asked by the lookup gate before the first Open Food Facts lookup (spec 2, FR-017). */
export default function LookupNoticeRoute() {
  const { request } = useLocalSearchParams<{ request: string }>();

  // Leaving without answering allows nothing now and asks again next time.
  useEffect(() => () => noticeChannel.cancel(request), [request]);

  function answer(value: 'accept' | 'reject') {
    noticeChannel.deliver(request, value);
    router.back();
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <LookupNoticeScreen onAccept={() => answer('accept')} onReject={() => answer('reject')} />
    </SafeAreaView>
  );
}
