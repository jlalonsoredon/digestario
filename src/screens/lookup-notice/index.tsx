import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { t } from '@/i18n';

interface Props {
  onAccept: () => void;
  onReject: () => void;
  busy?: boolean;
  error?: string | null;
}

/** Shown before the first Open Food Facts lookup (spec 2, FR-017). */
export function LookupNoticeScreen({ onAccept, onReject, busy = false, error = null }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('lookupNotice.title')}
      </Text>
      <Text style={styles.body}>{t('lookupNotice.what')}</Text>
      <Text style={styles.body}>{t('lookupNotice.server')}</Text>
      <Text style={styles.body}>{t('lookupNotice.choice')}</Text>
      {error !== null && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <View style={styles.actions}>
        <SecondaryButton label={t('lookupNotice.reject')} onPress={onReject} disabled={busy} />
        <PrimaryButton label={t('lookupNotice.accept')} onPress={onAccept} disabled={busy} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24, gap: 16 },
  title: { fontSize: 24, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 24 },
  error: { color: '#B3261E', fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
});
