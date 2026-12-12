import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { SettingsScreen } from '@/screens/settings';
import { useRepositories } from '@/storage/repositories';

export default function SettingsRoute() {
  const { appState } = useRepositories();
  const [lookupsEnabled, setLookupsEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      appState.lookupPreference().then(
        (value) => current && setLookupsEnabled(value === 'enabled'),
        () => undefined,
      );
      return () => {
        current = false;
      };
    }, [appState]),
  );

  async function changeLookups(enabled: boolean) {
    setError(null);
    setLookupsEnabled(enabled);
    try {
      await appState.setLookupPreference(enabled ? 'enabled' : 'disabled');
    } catch {
      setLookupsEnabled(!enabled);
      setError(t('settings.lookupsError'));
    }
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <SettingsScreen
        lookupsEnabled={lookupsEnabled}
        lookupsError={error}
        onChangeLookups={(enabled) => void changeLookups(enabled)}
        onShowDataSources={() => router.push('/settings/data-sources')}
        onShowNotice={() => router.push('/settings/notice')}
        onDeleteAll={() => router.push('/settings/delete-all')}
        onBack={() => router.back()}
      />
    </SafeAreaView>
  );
}
