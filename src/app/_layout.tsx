import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { DatabaseProvider } from '@/storage/database-context';
import { createExpoDatabaseLifecycle } from '@/storage/expo-database';

const lifecycle = createExpoDatabaseLifecycle();
const openDatabase = () => lifecycle.open();

export default function RootLayout() {
  return (
    <DatabaseProvider open={openDatabase}>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </DatabaseProvider>
  );
}
