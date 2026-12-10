import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';

import type { SqlDriver } from './sql-driver';

const DatabaseContext = createContext<SqlDriver | null>(null);

type State = { status: 'opening' } | { status: 'ready'; db: SqlDriver } | { status: 'failed' };

interface Props {
  open: () => Promise<SqlDriver>;
  children: ReactNode;
}

/** Opens the encrypted database once and makes it available to the screens below. */
export function DatabaseProvider({ open, children }: Props) {
  const [state, setState] = useState<State>({ status: 'opening' });
  const openRef = useRef(open);

  useEffect(() => {
    let active = true;
    openRef.current().then(
      (db) => active && setState({ status: 'ready', db }),
      // The error is not shown or logged: it may describe the device's storage.
      () => active && setState({ status: 'failed' }),
    );
    return () => {
      active = false;
    };
  }, []);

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
  return <DatabaseContext.Provider value={state.db}>{children}</DatabaseContext.Provider>;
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
