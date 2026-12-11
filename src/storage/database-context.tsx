import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';

import type { SqlDriver } from './sql-driver';

const DatabaseContext = createContext<SqlDriver | null>(null);
const RevisionContext = createContext(0);
const WipeContext = createContext<(() => Promise<void>) | null>(null);

type State = { status: 'opening' } | { status: 'ready'; db: SqlDriver } | { status: 'failed' };

interface Props {
  open: () => Promise<SqlDriver>;
  /** Housekeeping run after opening and each time the app returns to the foreground. */
  maintain?: (db: SqlDriver) => Promise<void>;
  /** Deletes all data for good (research R4); a fresh database is opened afterwards. */
  wipe?: (db: SqlDriver) => Promise<void>;
  children: ReactNode;
}

async function runMaintenance(maintain: Props['maintain'], db: SqlDriver): Promise<void> {
  // A failure must not lock the user out of the diary; it is retried on the next return.
  await maintain?.(db).catch(() => undefined);
}

/** Opens the encrypted database once and makes it available to the screens below. */
export function DatabaseProvider({ open, maintain, wipe, children }: Props) {
  const [state, setState] = useState<State>({ status: 'opening' });
  const [revision, setRevision] = useState(0);
  const openRef = useRef(open);
  const maintainRef = useRef(maintain);
  const wipeRef = useRef(wipe);
  // Each generation opens the database once; a wipe starts a new one.
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    void generation;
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
  }, [generation]);

  const readyDb = state.status === 'ready' ? state.db : null;

  const wipeAll = useCallback(async () => {
    if (readyDb === null || wipeRef.current === undefined) return;
    try {
      await wipeRef.current(readyDb);
    } finally {
      // Reopen even after a failure: the database may already be closed, and opening finishes
      // any wipe that was marked as pending (research R4).
      setState({ status: 'opening' });
      setRevision(0);
      setGeneration((g) => g + 1);
    }
  }, [readyDb]);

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
      <RevisionContext.Provider value={revision}>
        <WipeContext.Provider value={wipeAll}>{children}</WipeContext.Provider>
      </RevisionContext.Provider>
    </DatabaseContext.Provider>
  );
}

/** Changes each time background maintenance may have altered data: screens reload on it. */
export function useDatabaseRevision(): number {
  return useContext(RevisionContext);
}

/** Deletes all of the user's data and reopens an empty database (FR-028 to FR-030). */
export function useWipeAll(): () => Promise<void> {
  const wipeAll = useContext(WipeContext);
  if (wipeAll === null) throw new Error('useWipeAll must be used inside DatabaseProvider');
  return wipeAll;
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
