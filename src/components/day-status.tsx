import { StyleSheet, Text, View } from 'react-native';

import type { DayStatus } from '@/domain/day';
import { t } from '@/i18n';

import { SecondaryButton } from './buttons';

interface Props {
  status: DayStatus;
  onMark: () => void;
  onUnmark: () => void;
  busy?: boolean;
}

const BACKGROUND: Record<DayStatus, string> = {
  with_symptoms: '#FCE8E6',
  symptom_free: '#E6F4EA',
  no_data: '#F1F3F4',
};

/** State of the day at the top of the diary: three clearly different states (FR-022). */
export function DayStatusBar({ status, onMark, onUnmark, busy = false }: Props) {
  return (
    <View testID="day-status" style={[styles.bar, { backgroundColor: BACKGROUND[status] }]}>
      <Text style={styles.label}>{t(`day.status.${status}`)}</Text>
      {status === 'no_data' && (
        <SecondaryButton label={t('day.mark')} onPress={onMark} disabled={busy} />
      )}
      {status === 'symptom_free' && (
        <SecondaryButton label={t('day.unmark')} onPress={onUnmark} disabled={busy} />
      )}
      {status === 'with_symptoms' && <Text style={styles.hint}>{t('day.cannotMark')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { marginHorizontal: 16, padding: 12, borderRadius: 8, gap: 4 },
  label: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 14 },
});
