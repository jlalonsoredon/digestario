import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { ChoiceChips } from '@/components/choice-chips';
import { ConfirmPanel } from '@/components/confirm-panel';
import { DateTimeField } from '@/components/date-time-field';
import { LengthCounter } from '@/components/length-counter';
import { Select, type SelectOption } from '@/components/select';
import { DomainError } from '@/domain/errors';
import {
  INTENSITY_MAX,
  INTENSITY_MIN,
  OTHER_DESCRIPTION_MAX,
  SYMPTOM_NOTES_MAX,
  SYMPTOM_TYPES,
  type SymptomEnd,
  type SymptomInput,
  type SymptomType,
  validateSymptom,
} from '@/domain/symptom';
import { type Instant, localDateOf, localTimeOf, type RecordedTime } from '@/domain/time';
import { errorText, formatHourMinute, formatLocalDate, t } from '@/i18n';
import type { Symptom } from '@/storage/repositories/symptom-repository';

interface Props {
  /** Present when editing an existing symptom. */
  initial?: Symptom;
  initialTime: RecordedTime;
  now: () => Instant;
  toRecordedTime: (utc: Instant) => RecordedTime;
  save: (input: SymptomInput, options?: { clearSymptomFree: boolean }) => Promise<void>;
  onSaved: () => void;
  onCancel?: () => void;
  /** Present when editing: deletes the symptom for good (FR-026). */
  deleteRecord?: () => Promise<void>;
  onDeleted?: () => void;
}

type EndMode = SymptomEnd['kind'];

const TYPE_OPTIONS: readonly SelectOption<SymptomType>[] = [
  { value: null, label: t('symptomForm.type.none') },
  ...SYMPTOM_TYPES.map((type) => ({ value: type, label: t(`symptomType.${type}`) })),
];

const INTENSITY_OPTIONS = Array.from({ length: INTENSITY_MAX - INTENSITY_MIN + 1 }, (_, i) => ({
  value: INTENSITY_MIN + i,
  label: String(INTENSITY_MIN + i),
}));

const END_OPTIONS = (['ongoing', 'at', 'duration'] as const).map((kind) => ({
  value: kind,
  label: t(`symptomForm.end.${kind}`),
}));

function toNumber(text: string): number {
  const value = Number.parseInt(text, 10);
  return Number.isNaN(value) ? 0 : value;
}

export function SymptomFormScreen(props: Props) {
  const { initial } = props;
  const [type, setType] = useState<SymptomType | null>(initial?.type ?? null);
  const [otherDescription, setOtherDescription] = useState(initial?.otherDescription ?? '');
  const [startedAt, setStartedAt] = useState<RecordedTime>(initial?.startedAt ?? props.initialTime);
  const [intensity, setIntensity] = useState<number | null>(initial?.intensity ?? null);
  const [endMode, setEndMode] = useState<EndMode>(initial?.endedAtUtc != null ? 'at' : 'ongoing');
  const [endAt, setEndAt] = useState<Instant>(initial?.endedAtUtc ?? props.now());
  const [hours, setHours] = useState('');
  const [minutes, setMinutes] = useState('');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** Input waiting for confirmation because its day is marked as symptom free (FR-021). */
  const [pendingConflict, setPendingConflict] = useState<SymptomInput | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  /** Only a saved symptom can be deleted. */
  const canDelete = initial !== undefined && props.deleteRecord !== undefined;

  async function deleteSymptom() {
    if (!canDelete || !props.deleteRecord) return;
    setDeleting(true);
    setError(null);
    try {
      await props.deleteRecord();
    } catch {
      setError(t('symptomForm.deleteError'));
      setDeleting(false);
      setConfirmingDelete(false);
      return;
    }
    setDeleting(false);
    props.onDeleted?.();
  }

  const today = localDateOf(props.toRecordedTime(props.now()));
  const endTime = props.toRecordedTime(endAt);

  function end(): SymptomEnd {
    if (endMode === 'at') return { kind: 'at', utc: endAt };
    if (endMode === 'duration') {
      return { kind: 'duration', minutes: toNumber(hours) * 60 + toNumber(minutes) };
    }
    return { kind: 'ongoing' };
  }

  async function submit() {
    const input: SymptomInput = { type, otherDescription, startedAt, intensity, end: end(), notes };
    try {
      validateSymptom(input, props.now());
    } catch (failure) {
      if (failure instanceof DomainError) {
        setError(errorText(failure.code));
        return;
      }
      throw failure;
    }
    await persist(input, false);
  }

  async function persist(input: SymptomInput, clearSymptomFree: boolean) {
    setError(null);
    setSaving(true);
    try {
      if (clearSymptomFree) await props.save(input, { clearSymptomFree: true });
      else await props.save(input);
    } catch (failure) {
      setSaving(false);
      if (failure instanceof DomainError && failure.code === 'symptom.dayMarkedSymptomFree') {
        setPendingConflict(input);
        return;
      }
      setError(
        failure instanceof DomainError ? errorText(failure.code) : t('symptomForm.saveError'),
      );
      return;
    }
    setSaving(false);
    props.onSaved();
  }

  function confirmConflict() {
    const input = pendingConflict;
    setPendingConflict(null);
    if (input !== null) void persist(input, true);
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.title}>
        {initial ? t('symptomForm.editTitle') : t('symptomForm.title')}
      </Text>

      {initial?.autoClosed && (
        <Text style={styles.notice}>{t('symptomForm.autoClosedNotice')}</Text>
      )}

      <Select
        testID="symptom-type"
        label={t('symptomForm.type')}
        value={type}
        options={TYPE_OPTIONS}
        onChange={setType}
      />

      {type === 'other' && (
        <View style={styles.field}>
          <Text style={styles.label}>{t('symptomForm.otherDescription')}</Text>
          <TextInput
            accessibilityLabel={t('symptomForm.otherDescription')}
            value={otherDescription}
            onChangeText={setOtherDescription}
            maxLength={OTHER_DESCRIPTION_MAX}
            style={styles.input}
          />
          <LengthCounter length={otherDescription.length} max={OTHER_DESCRIPTION_MAX} />
        </View>
      )}

      <DateTimeField
        testID="symptom-start"
        label={t('symptomForm.start')}
        dateLabel={t('mealForm.date')}
        timeLabel={t('mealForm.time')}
        dateText={formatLocalDate(localDateOf(startedAt), today)}
        timeText={formatHourMinute(localTimeOf(startedAt))}
        value={startedAt.utc}
        maximum={props.now()}
        onChange={(utc) => setStartedAt(props.toRecordedTime(utc))}
      />

      <View style={styles.field}>
        <Text style={styles.label}>{t('symptomForm.intensity')}</Text>
        <ChoiceChips
          testID="symptom-intensity"
          label={t('symptomForm.intensity')}
          options={INTENSITY_OPTIONS}
          value={intensity}
          onChange={setIntensity}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('symptomForm.end')}</Text>
        <ChoiceChips
          label={t('symptomForm.end')}
          options={END_OPTIONS}
          value={endMode}
          onChange={(mode) => mode !== null && setEndMode(mode)}
        />
        {endMode === 'at' && (
          <DateTimeField
            testID="symptom-end"
            label={t('symptomForm.endTime')}
            dateLabel={t('mealForm.date')}
            timeLabel={t('mealForm.time')}
            dateText={formatLocalDate(localDateOf(endTime), today)}
            timeText={formatHourMinute(localTimeOf(endTime))}
            value={endAt}
            maximum={props.now()}
            onChange={setEndAt}
          />
        )}
        {endMode === 'duration' && (
          <View style={styles.durationRow}>
            <TextInput
              accessibilityLabel={t('symptomForm.hours')}
              placeholder={t('symptomForm.hours')}
              value={hours}
              onChangeText={setHours}
              keyboardType="number-pad"
              maxLength={2}
              style={[styles.input, styles.durationInput]}
            />
            <TextInput
              accessibilityLabel={t('symptomForm.minutes')}
              placeholder={t('symptomForm.minutes')}
              value={minutes}
              onChangeText={setMinutes}
              keyboardType="number-pad"
              maxLength={2}
              style={[styles.input, styles.durationInput]}
            />
          </View>
        )}
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('symptomForm.notes')}</Text>
        <TextInput
          accessibilityLabel={t('symptomForm.notes')}
          value={notes}
          onChangeText={setNotes}
          maxLength={SYMPTOM_NOTES_MAX}
          multiline
          style={[styles.input, styles.notes]}
        />
        <LengthCounter length={notes.length} max={SYMPTOM_NOTES_MAX} />
      </View>

      {error !== null && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}

      {pendingConflict !== null && (
        <View accessibilityRole="alert" style={styles.conflict}>
          <Text style={styles.conflictText}>{t('symptomForm.symptomFreeConflict')}</Text>
          <View style={styles.actions}>
            <SecondaryButton
              label={t('symptomForm.symptomFreeCancel')}
              onPress={() => setPendingConflict(null)}
            />
            <PrimaryButton label={t('symptomForm.symptomFreeConfirm')} onPress={confirmConflict} />
          </View>
        </View>
      )}

      {confirmingDelete && (
        <ConfirmPanel
          message={t('symptomForm.deleteQuestion')}
          confirmLabel={t('symptomForm.deleteConfirm')}
          busy={deleting}
          onConfirm={() => void deleteSymptom()}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}

      <View style={styles.actions}>
        {canDelete && (
          <SecondaryButton
            label={t('symptomForm.delete')}
            onPress={() => setConfirmingDelete(true)}
          />
        )}
        {props.onCancel && (
          <SecondaryButton label={t('symptomForm.cancel')} onPress={props.onCancel} />
        )}
        <PrimaryButton label={t('symptomForm.save')} onPress={submit} disabled={saving} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  title: { fontSize: 22, fontWeight: '600' },
  notice: { fontSize: 15, padding: 12, borderRadius: 8, backgroundColor: '#FFF4D6' },
  field: { gap: 8 },
  label: { fontSize: 14, fontWeight: '600' },
  input: { minHeight: 48, fontSize: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  durationRow: { flexDirection: 'row', gap: 16 },
  durationInput: { width: 96 },
  notes: {
    minHeight: 96,
    textAlignVertical: 'top',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    padding: 8,
  },
  error: { color: '#B3261E', fontSize: 16 },
  conflict: { gap: 12, padding: 12, borderRadius: 8, backgroundColor: '#FFF4D6' },
  conflictText: { fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
});
