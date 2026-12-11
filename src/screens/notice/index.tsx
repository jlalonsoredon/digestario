import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { t } from '@/i18n';

interface Props {
  /** Present on first use: the diary is reached only by accepting (FR-002). */
  onAccept?: () => void;
  /** Present when read again from the settings. */
  onBack?: () => void;
  error?: string | null;
  busy?: boolean;
}

export function NoticeScreen({ onAccept, onBack, error = null, busy = false }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('notice.title')}
      </Text>
      <Text style={styles.body}>{t('notice.diary')}</Text>
      <Text style={styles.body}>{t('notice.noDiagnosis')}</Text>
      <Text style={styles.body}>{t('notice.privacy')}</Text>
      {error !== null && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <View style={styles.actions}>
        {onBack && <SecondaryButton label={t('notice.back')} onPress={onBack} />}
        {onAccept && (
          <PrimaryButton label={t('notice.accept')} onPress={onAccept} disabled={busy} />
        )}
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
