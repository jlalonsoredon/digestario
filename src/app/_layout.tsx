import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';

import { NoticeGate } from '@/screens/notice/gate';
import { DatabaseProvider } from '@/storage/database-context';
import { createExpoDatabaseLifecycle } from '@/storage/expo-database';
import { createMaintenance } from '@/storage/maintenance';
import { appDeps, useRepositories } from '@/storage/repositories';
import type { SqlDriver } from '@/storage/sql-driver';

const lifecycle = createExpoDatabaseLifecycle();
const openDatabase = () => lifecycle.open();
const wipeDatabase = (db: SqlDriver) => lifecycle.wipeAll(db);
const maintain = createMaintenance(appDeps);

/** The diary is reached only after accepting the notice; a wipe remounts this and asks again. */
function NoticeGuard({ children }: { children: ReactNode }) {
  const { appState } = useRepositories();
  return (
    <NoticeGate
      isAccepted={async () => (await appState.noticeAcceptedAt()) !== null}
      accept={() => appState.acceptNotice()}
    >
      {children}
    </NoticeGate>
  );
}

export default function RootLayout() {
  return (
    <DatabaseProvider open={openDatabase} maintain={maintain} wipe={wipeDatabase}>
      <NoticeGuard>
        <Stack screenOptions={{ headerShown: false }} />
      </NoticeGuard>
      <StatusBar style="auto" />
    </DatabaseProvider>
  );
}
