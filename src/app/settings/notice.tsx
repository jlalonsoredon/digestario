import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NoticeScreen } from '@/screens/notice';

/** The initial notice, read-only (FR-002). */
export default function SettingsNoticeRoute() {
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <NoticeScreen onBack={() => router.back()} />
    </SafeAreaView>
  );
}
