import { StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';

import { PrimaryButton, SecondaryButton } from './buttons';

interface Props {
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}

/** An inline confirmation, used before anything that cannot be undone. */
export function ConfirmPanel({ message, confirmLabel, onConfirm, onCancel, busy = false }: Props) {
  return (
    <View accessibilityRole="alert" style={styles.panel}>
      <Text style={styles.message}>{message}</Text>
      <View style={styles.actions}>
        <SecondaryButton label={t('confirm.cancel')} onPress={onCancel} disabled={busy} />
        <PrimaryButton label={confirmLabel} onPress={onConfirm} disabled={busy} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12, padding: 12, borderRadius: 8, backgroundColor: '#FFF4D6' },
  message: { fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
});
