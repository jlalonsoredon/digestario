import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { DomainError } from '@/domain/errors';
import { errorText, t } from '@/i18n';

import { ConfirmPanel } from './confirm-panel';

interface Props {
  name: string;
  archived: boolean;
  /** What deactivating does, shown before confirming; never says "eliminar" (FR-014). */
  archiveMessage: string;
  onArchive?: () => Promise<void>;
  /** Rejects with a `*.nameTaken` DomainError when the name is in use (FR-012). */
  onReactivate?: (newName?: string) => Promise<void>;
  onDelete?: () => Promise<void>;
  /** Why it cannot be deleted for good, or null when it can (FR-013). */
  deleteBlocked?: string | null;
}

type Step = 'idle' | 'confirmArchive' | 'confirmDelete' | 'rename';

/** "Desactivar" / "Reactivar" / "Eliminar definitivamente" for recipes and ingredients (US5, US6). */
export function ArchiveActions(props: Props) {
  const { name, archived } = props;
  const [step, setStep] = useState<Step>('idle');
  const [newName, setNewName] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setStep('idle');
    } catch (failure) {
      if (failure instanceof DomainError && failure.code.endsWith('.nameTaken')) {
        setError(errorText(failure.code));
        setStep('rename');
      } else {
        setError(failure instanceof DomainError ? errorText(failure.code) : t('archive.error'));
      }
    } finally {
      setBusy(false);
    }
  }

  const reactivate = props.onReactivate;
  const remove = props.onDelete;
  const archive = props.onArchive;

  return (
    <View style={styles.box}>
      {error !== null && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}

      {!archived && archive && step !== 'confirmArchive' && (
        <Action
          label={t('archive.deactivate', { name })}
          text={t('archive.deactivateShort')}
          onPress={() => setStep('confirmArchive')}
        />
      )}
      {!archived && archive && step === 'confirmArchive' && (
        <ConfirmPanel
          message={props.archiveMessage}
          confirmLabel={t('archive.confirmDeactivate')}
          onConfirm={() => void run(archive)}
          onCancel={() => setStep('idle')}
          busy={busy}
        />
      )}

      {archived && reactivate && step !== 'rename' && (
        <Action
          label={t('archive.reactivate', { name })}
          text={t('archive.reactivateShort')}
          onPress={() => void run(() => reactivate(undefined))}
        />
      )}
      {archived && reactivate && step === 'rename' && (
        <View style={styles.rename}>
          <TextInput
            accessibilityLabel={t('archive.newName', { name })}
            value={newName}
            onChangeText={setNewName}
            style={styles.input}
          />
          <Action
            label={t('archive.reactivateWithName')}
            text={t('archive.reactivateWithName')}
            onPress={() => void run(() => reactivate(newName))}
          />
        </View>
      )}

      {archived && remove && props.deleteBlocked != null && (
        <Text style={styles.blocked}>{props.deleteBlocked}</Text>
      )}
      {archived && remove && props.deleteBlocked == null && step !== 'confirmDelete' && (
        <Action
          label={t('archive.delete', { name })}
          text={t('archive.deleteShort')}
          onPress={() => setStep('confirmDelete')}
        />
      )}
      {archived && remove && props.deleteBlocked == null && step === 'confirmDelete' && (
        <ConfirmPanel
          message={t('archive.deleteQuestion', { name })}
          confirmLabel={t('archive.confirmDelete')}
          onConfirm={() => void run(remove)}
          onCancel={() => setStep('idle')}
          busy={busy}
        />
      )}
    </View>
  );
}

function Action(props: { label: string; text: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      style={styles.action}
    >
      <Text style={styles.actionText}>{props.text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  action: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  actionText: { color: '#1F5F8B', fontSize: 16, fontWeight: '600' },
  rename: { gap: 4 },
  input: { minHeight: 48, fontSize: 16, borderBottomWidth: 1, borderColor: '#999999' },
  blocked: { fontSize: 15, color: '#555555' },
  error: { color: '#B3261E', fontSize: 16 },
});
