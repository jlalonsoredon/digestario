import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SettingsScreen } from '@/screens/settings';

export default function SettingsRoute() {
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <SettingsScreen
        onShowNotice={() => router.push('/settings/notice')}
        onDeleteAll={() => router.push('/settings/delete-all')}
        onBack={() => router.back()}
      />
    </SafeAreaView>
  );
}
