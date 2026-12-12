import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DataSourcesScreen } from '@/screens/data-sources';

export default function DataSourcesRoute() {
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <DataSourcesScreen onBack={() => router.back()} />
    </SafeAreaView>
  );
}
