import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { parseTypedBarcode } from '@/domain/barcode';
import { DomainError } from '@/domain/errors';
import { errorText, t } from '@/i18n';

interface Props {
  /** Receives the normalized code, the same one scanning would give (FR-009). */
  onCode: (code: string) => void;
  onBack: () => void;
}

/** Typing a barcode by hand, checked before any use (spec 2, FR-007, FR-008). */
export function ManualEntryScreen({ onCode, onBack }: Props) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);

  function use() {
    let code: string;
    try {
      code = parseTypedBarcode(typed);
    } catch (failure) {
      if (!(failure instanceof DomainError)) throw failure;
      setError(errorText(failure.code));
      return;
    }
    onCode(code);
  }

  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('manualEntry.title')}
      </Text>
      <Text style={styles.hint}>{t('manualEntry.hint')}</Text>
      <TextInput
        accessibilityLabel={t('manualEntry.field')}
        value={typed}
        onChangeText={(text) => {
          setTyped(text);
          setError(null);
        }}
        keyboardType="number-pad"
        maxLength={16}
        autoFocus
        onSubmitEditing={use}
        style={styles.input}
      />
      {error !== null && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <View style={styles.actions}>
        <SecondaryButton label={t('manualEntry.back')} onPress={onBack} />
        <PrimaryButton label={t('manualEntry.use')} onPress={use} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, gap: 16 },
  title: { fontSize: 22, fontWeight: '600' },
  hint: { fontSize: 16, color: '#555' },
  input: { minHeight: 48, fontSize: 22, letterSpacing: 2, borderBottomWidth: 1 },
  error: { color: '#B3261E', fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
});
