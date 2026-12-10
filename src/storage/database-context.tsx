import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';

import type { SqlDriver } from './sql-driver';

const DatabaseContext = createContext<SqlDriver | null>(null);
const RevisionContext = createContext(0);

type State = { status: 'opening' } | { status: 'ready'; db: SqlDriver } | { status: 'failed' };

interface Props {
  open: () => Promise<SqlDriver>;
  /** Housekeeping run after opening and each time the app returns to the foreground. */
  maintain?: (db: SqlDriver) => Promise<void>;
  children: ReactNode;
}

async function runMaintenance(maintain: Props['maintain'], db: SqlDriver): Promise<void> {
  // A failure must not lock the user out of the diary; it is retried on the next return.
  await maintain?.(db).catch(() => undefined);
}

/** Opens the encrypted database once and makes it available to the screens below. */
export function DatabaseProvider({ open, maintain, children }: Props) {
  const [state, setState] = useState<State>({ status: 'opening' });
  const [revision, setRevision] = useState(0);
  const openRef = useRef(open);
  const maintainRef = useRef(maintain);

  useEffect(() => {
    let active = true;
    openRef
      .current()
      .then(async (db) => {
        await runMaintenance(maintainRef.current, db);
        return db;
      })
      .then(
        (db) => active && setState({ status: 'ready', db }),
        // The error is not shown or logged: it may describe the device's storage.
        () => active && setState({ status: 'failed' }),
      );
    return () => {
      active = false;
    };
  }, []);

  const readyDb = state.status === 'ready' ? state.db : null;
  useEffect(() => {
    if (readyDb === null) return;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      void runMaintenance(maintainRef.current, readyDb).then(() => setRevision((r) => r + 1));
    });
    return () => subscription.remove();
  }, [readyDb]);

  if (state.status === 'opening') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator accessibilityLabel={t('common.loading')} />
      </View>
    );
  }
  if (state.status === 'failed') {
    return (
      <View style={styles.centered}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('storage.openError.title')}
        </Text>
        <Text style={styles.body}>{t('storage.openError.body')}</Text>
      </View>
    );
  }
  return (
    <DatabaseContext.Provider value={state.db}>
      <RevisionContext.Provider value={revision}>{children}</RevisionContext.Provider>
    </DatabaseContext.Provider>
  );
}

/** Changes each time background maintenance may have altered data: screens reload on it. */
export function useDatabaseRevision(): number {
  return useContext(RevisionContext);
}

export function useDatabase(): SqlDriver {
  const db = useContext(DatabaseContext);
  if (db === null) throw new Error('useDatabase must be used inside DatabaseProvider');
  return db;
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 20, fontWeight: '600', textAlign: 'center' },
  body: { fontSize: 16, textAlign: 'center' },
});
