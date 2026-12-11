import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { t } from '@/i18n';

/** The exact word the user must type (FR-028). */
export const CONFIRMATION_WORD = 'BORRAR';

interface Props {
  wipe: () => Promise<void>;
  onDone: () => void;
  onCancel: () => void;
}

export function DeleteAllScreen({ wipe, onDone, onCancel }: Props) {
  const [word, setWord] = useState('');
  const [wiping, setWiping] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirmed = word === CONFIRMATION_WORD;

  async function confirm() {
    if (!confirmed || wiping) return;
    setWiping(true);
    setFailed(false);
    try {
      await wipe();
    } catch {
      // The error is not shown or logged: it may describe the device's storage.
      setFailed(true);
      setWiping(false);
      return;
    }
    onDone();
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.title}>
        {t('deleteAll.title')}
      </Text>
      <Text style={styles.body}>{t('deleteAll.explanation')}</Text>
      <Text style={styles.body}>{t('deleteAll.instruction')}</Text>
      <TextInput
        accessibilityLabel={t('deleteAll.inputLabel')}
        value={word}
        onChangeText={setWord}
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!wiping}
        style={styles.input}
      />
      {wiping && <Text style={styles.body}>{t('deleteAll.inProgress')}</Text>}
      {failed && (
        <Text accessibilityRole="alert" style={styles.error}>
          {t('deleteAll.error')}
        </Text>
      )}
      <View style={styles.actions}>
        <SecondaryButton label={t('deleteAll.cancel')} onPress={onCancel} disabled={wiping} />
        <PrimaryButton
          label={t('deleteAll.confirm')}
          onPress={confirm}
          disabled={!confirmed || wiping}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  title: { fontSize: 22, fontWeight: '600' },
  body: { fontSize: 16 },
  input: { minHeight: 48, fontSize: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  error: { color: '#B3261E', fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
});
