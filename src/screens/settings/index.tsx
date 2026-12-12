import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { SecondaryButton } from '@/components/buttons';
import { t } from '@/i18n';

interface Props {
  onShowNotice: () => void;
  onDeleteAll: () => void;
  onBack: () => void;
  /** Whether Open Food Facts lookups are on; unanswered counts as off (spec 2, FR-018). */
  lookupsEnabled: boolean;
  onChangeLookups: (enabled: boolean) => void;
  onShowDataSources: () => void;
  lookupsError?: string | null;
}

export function SettingsScreen(props: Props) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('settings.title')}
      </Text>
      <View style={styles.toggleRow}>
        <View style={styles.toggleText}>
          <Text style={styles.toggleLabel}>{t('settings.lookups')}</Text>
          <Text style={styles.hint}>{t('settings.lookupsHint')}</Text>
        </View>
        <Switch
          accessible
          accessibilityRole="switch"
          accessibilityState={{ checked: props.lookupsEnabled }}
          accessibilityLabel={t('settings.lookups')}
          value={props.lookupsEnabled}
          onValueChange={props.onChangeLookups}
        />
      </View>
      {props.lookupsError ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {props.lookupsError}
        </Text>
      ) : null}
      <SecondaryButton label={t('settings.dataSources')} onPress={props.onShowDataSources} />
      <SecondaryButton label={t('settings.notice')} onPress={props.onShowNotice} />
      <SecondaryButton label={t('settings.deleteAll')} onPress={props.onDeleteAll} />
      <SecondaryButton label={t('settings.back')} onPress={props.onBack} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 8, alignItems: 'flex-start' },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch' },
  toggleText: { flex: 1, gap: 4 },
  toggleLabel: { fontSize: 17 },
  hint: { fontSize: 14, color: '#555' },
  error: { color: '#B3261E', fontSize: 16 },
});
