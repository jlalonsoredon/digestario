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
        // After a wipe the provider reopens the database and remounts the app on the diary.
        // The initial notice (US4) will be shown from there once it exists.
        onDone={() => undefined}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}
