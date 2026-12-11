import { ScrollView, StyleSheet, Text } from 'react-native';

import { SecondaryButton } from '@/components/buttons';
import { t } from '@/i18n';

interface Props {
  onShowNotice: () => void;
  onDeleteAll: () => void;
  onBack: () => void;
}

export function SettingsScreen({ onShowNotice, onDeleteAll, onBack }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('settings.title')}
      </Text>
      <SecondaryButton label={t('settings.notice')} onPress={onShowNotice} />
      <SecondaryButton label={t('settings.deleteAll')} onPress={onDeleteAll} />
      <SecondaryButton label={t('settings.back')} onPress={onBack} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 8, alignItems: 'flex-start' },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8 },
});
