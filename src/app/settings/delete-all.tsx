import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeleteAllScreen } from '@/screens/delete-all';
import { useWipeAll } from '@/storage/database-context';

export default function DeleteAllRoute() {
  const wipeAll = useWipeAll();
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <DeleteAllScreen
        wipe={wipeAll}
        // After a wipe the provider reopens the database and remounts the app, which shows
        // the initial notice again (FR-001).
        onDone={() => undefined}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}
