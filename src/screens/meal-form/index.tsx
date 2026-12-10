import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { DateTimeField } from '@/components/date-time-field';
import { FoodItemInput } from '@/components/food-item-input';
import { LengthCounter } from '@/components/length-counter';
import { Select, type SelectOption } from '@/components/select';
import { DomainError } from '@/domain/errors';
import {
  MEAL_NOTES_MAX,
  MEAL_TYPES,
  type MealInput,
  type MealType,
  type Portion,
  proposeMealType,
  validateMeal,
} from '@/domain/meal';
import { type Instant, localDateOf, localTimeOf, type RecordedTime } from '@/domain/time';
import { errorText, formatHourMinute, formatLocalDate, t } from '@/i18n';

interface Props {
  initialTime: RecordedTime;
  now: () => Instant;
  /** Device zone and offset for a picked instant. */
  toRecordedTime: (utc: Instant) => RecordedTime;
  searchSuggestions: (text: string) => Promise<string[]>;
  save: (input: MealInput) => Promise<void>;
  onSaved: () => void;
  onCancel?: () => void;
}

interface FoodRow {
  key: number;
  name: string;
  portion: Portion | null;
}

const TYPE_OPTIONS: readonly SelectOption<MealType>[] = [
  ...MEAL_TYPES.map((type) => ({ value: type, label: t(`mealType.${type}`) })),
  { value: null, label: t('mealForm.type.none') },
];

export function MealFormScreen(props: Props) {
  const [eatenAt, setEatenAt] = useState(props.initialTime);
  const [mealType, setMealType] = useState<MealType | null>(
    proposeMealType(localTimeOf(props.initialTime).hour),
  );
  const [typeChosen, setTypeChosen] = useState(false);
  const nextKey = useRef(1);
  const [rows, setRows] = useState<FoodRow[]>([{ key: 0, name: '', portion: null }]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const today = localDateOf(props.toRecordedTime(props.now()));

  function changeTime(utc: Instant) {
    const time = props.toRecordedTime(utc);
    setEatenAt(time);
    if (!typeChosen) setMealType(proposeMealType(localTimeOf(time).hour));
  }

  function updateRow(key: number, change: Partial<FoodRow>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }

  async function submit() {
    const input: MealInput = {
      eatenAt,
      mealType,
      items: rows.map((row) => ({ name: row.name, portion: row.portion })),
      notes,
    };
    try {
      validateMeal(input, props.now());
    } catch (failure) {
      if (failure instanceof DomainError) {
        setError(errorText(failure.code));
        return;
      }
      throw failure;
    }
    setError(null);
    setSaving(true);
    try {
      await props.save(input);
    } catch (failure) {
      // Nothing is lost: the form keeps every field (spec, edge case "fallo al guardar").
      setError(failure instanceof DomainError ? errorText(failure.code) : t('mealForm.saveError'));
      setSaving(false);
      return;
    }
    setSaving(false);
    props.onSaved();
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.title}>
        {t('mealForm.title')}
      </Text>

      <DateTimeField
        testID="meal-time"
        label={t('mealForm.when')}
        dateLabel={t('mealForm.date')}
        timeLabel={t('mealForm.time')}
        dateText={formatLocalDate(localDateOf(eatenAt), today)}
        timeText={formatHourMinute(localTimeOf(eatenAt))}
        value={eatenAt.utc}
        maximum={props.now()}
        onChange={changeTime}
      />

      <Select
        testID="meal-type"
        label={t('mealForm.type')}
        value={mealType}
        options={TYPE_OPTIONS}
        onChange={(type) => {
          setMealType(type);
          setTypeChosen(true);
        }}
      />

      <Text style={styles.section}>{t('mealForm.foods')}</Text>
      {rows.map((row, index) => (
        <FoodItemInput
          key={row.key}
          index={index}
          name={row.name}
          portion={row.portion}
          onChangeName={(name) => updateRow(row.key, { name })}
          onChangePortion={(portion) => updateRow(row.key, { portion })}
          onRemove={
            rows.length > 1
              ? () => setRows((current) => current.filter((r) => r.key !== row.key))
              : undefined
          }
          searchSuggestions={props.searchSuggestions}
        />
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('mealForm.addFood')}
        onPress={() =>
          setRows((current) => [...current, { key: nextKey.current++, name: '', portion: null }])
        }
        style={styles.secondaryButton}
      >
        <Text style={styles.secondaryText}>{t('mealForm.addFood')}</Text>
      </Pressable>

      <View style={styles.notes}>
        <Text style={styles.section}>{t('mealForm.notes')}</Text>
        <TextInput
          accessibilityLabel={t('mealForm.notes')}
          value={notes}
          onChangeText={setNotes}
          maxLength={MEAL_NOTES_MAX}
          multiline
          style={styles.notesInput}
        />
        <LengthCounter length={notes.length} max={MEAL_NOTES_MAX} />
      </View>

      {error !== null && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}

      <View style={styles.actions}>
        {props.onCancel && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mealForm.cancel')}
            onPress={props.onCancel}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryText}>{t('mealForm.cancel')}</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('mealForm.save')}
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={submit}
          style={styles.primaryButton}
        >
          <Text style={styles.primaryText}>{t('mealForm.save')}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  title: { fontSize: 22, fontWeight: '600' },
  section: { fontSize: 14, fontWeight: '600' },
  notes: { gap: 4 },
  notesInput: {
    minHeight: 96,
    fontSize: 16,
    textAlignVertical: 'top',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    padding: 8,
  },
  error: { color: '#B3261E', fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  primaryButton: {
    minHeight: 48,
    paddingHorizontal: 24,
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: '#1F5F8B',
  },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  secondaryButton: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
  secondaryText: { color: '#1F5F8B', fontSize: 16, fontWeight: '600' },
});
