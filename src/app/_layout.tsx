import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { DatabaseProvider } from '@/storage/database-context';
import { createExpoDatabaseLifecycle } from '@/storage/expo-database';
import { createMaintenance } from '@/storage/maintenance';
import { appDeps } from '@/storage/repositories';
import type { SqlDriver } from '@/storage/sql-driver';

const lifecycle = createExpoDatabaseLifecycle();
const openDatabase = () => lifecycle.open();
const wipeDatabase = (db: SqlDriver) => lifecycle.wipeAll(db);
const maintain = createMaintenance(appDeps);

export default function RootLayout() {
  return (
    <DatabaseProvider open={openDatabase} maintain={maintain} wipe={wipeDatabase}>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </DatabaseProvider>
  );
}
