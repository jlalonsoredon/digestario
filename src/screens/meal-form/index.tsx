import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { SecondaryButton } from '@/components/buttons';
import { ConfirmPanel } from '@/components/confirm-panel';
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
import type { Meal } from '@/storage/repositories/meal-repository';

interface Props {
  /** Present when editing a saved meal (FR-024). */
  initial?: Meal;
  initialTime: RecordedTime;
  now: () => Instant;
  /** Device zone and offset for a picked instant. */
  toRecordedTime: (utc: Instant) => RecordedTime;
  searchSuggestions: (text: string) => Promise<string[]>;
  hideSuggestion?: (name: string) => Promise<void>;
  save: (input: MealInput) => Promise<void>;
  onSaved: () => void;
  onCancel?: () => void;
  /** Present when editing: deletes the meal for good (FR-026). */
  deleteRecord?: () => Promise<void>;
  onDeleted?: () => void;
  /** Opens the scanner; resolves with the normalized code, or null if closed (spec 2). */
  scanBarcode?: () => Promise<string | null>;
  /** Name proposed for a code (FR-011); null when it has to be typed. */
  resolveBarcode?: (code: string) => Promise<BarcodeAnswer>;
  /** Opens the product sheet of a code (FR-027). */
  showProduct?: (code: string) => void;
}

/** What resolving a code gave; `status` says why a name is missing (FR-021). */
export interface BarcodeAnswer {
  name: string | null;
  status?: 'found' | 'not_found' | 'failed' | 'disabled';
}

type ScanIssue = 'not_found' | 'failed' | 'disabled';

const ISSUE_TEXT = {
  not_found: 'mealForm.scanNotFound',
  failed: 'mealForm.scanFailed',
  disabled: 'mealForm.scanNoLookup',
} as const;

interface FoodRow {
  key: number;
  name: string;
  portion: Portion | null;
  /** Code the food was filled from (FR-013). */
  barcode?: string;
  resolving?: boolean;
  /** Typed since the last scan: a late answer must not overwrite it (FR-022). */
  nameTouched?: boolean;
  /** Why the name has to be typed, until the user types it. */
  issue?: ScanIssue;
}

const TYPE_OPTIONS: readonly SelectOption<MealType>[] = [
  ...MEAL_TYPES.map((type) => ({ value: type, label: t(`mealType.${type}`) })),
  { value: null, label: t('mealForm.type.none') },
];

function initialRows(meal: Meal | undefined): FoodRow[] {
  if (!meal || meal.items.length === 0) return [{ key: 0, name: '', portion: null }];
  return meal.items.map((item, key) => ({
    key,
    name: item.name,
    portion: item.portion,
    barcode: item.barcode,
  }));
}

export function MealFormScreen(props: Props) {
  const { initial } = props;
  const [eatenAt, setEatenAt] = useState(initial?.eatenAt ?? props.initialTime);
  const [mealType, setMealType] = useState<MealType | null>(
    initial ? initial.mealType : proposeMealType(localTimeOf(props.initialTime).hour),
  );
  // A saved meal's type was already decided: changing the time does not re-propose it.
  const [typeChosen, setTypeChosen] = useState(initial !== undefined);
  const [rows, setRows] = useState<FoodRow[]>(() => initialRows(initial));
  const nextKey = useRef(rows.length);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState<'delete' | 'removeLast' | null>(null);
  const [deleting, setDeleting] = useState(false);
  /** Latest scan of each row: only its answer may fill the name. */
  const scans = useRef(new Map<number, number>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { scanBarcode, resolveBarcode } = props;
  const canScan = scanBarcode !== undefined && resolveBarcode !== undefined;
  /** Only a saved meal can be deleted. */
  const canDelete = initial !== undefined && props.deleteRecord !== undefined;

  async function deleteMeal() {
    if (!canDelete || !props.deleteRecord) return;
    setDeleting(true);
    setError(null);
    try {
      await props.deleteRecord();
    } catch {
      setError(t('mealForm.deleteError'));
      setDeleting(false);
      setConfirming(null);
      return;
    }
    setDeleting(false);
    props.onDeleted?.();
  }

  function removeRow(key: number) {
    if (rows.length > 1) {
      setRows((current) => current.filter((r) => r.key !== key));
      return;
    }
    // FR-025: a meal never stays without foods; ask whether to delete it instead.
    setConfirming('removeLast');
  }

  const today = localDateOf(props.toRecordedTime(props.now()));

  function changeTime(utc: Instant) {
    const time = props.toRecordedTime(utc);
    setEatenAt(time);
    if (!typeChosen) setMealType(proposeMealType(localTimeOf(time).hour));
  }

  function updateRow(key: number, change: Partial<FoodRow>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }

  async function scan(key: number) {
    if (!scanBarcode) return;
    const code = await scanBarcode();
    if (code === null) return;
    updateRow(key, { barcode: code, nameTouched: false });
    await resolve(key, code);
  }

  /** Asks for the name of `code` once: on a scan or a "Reintentar" press (FR-019). */
  async function resolve(key: number, code: string) {
    if (!resolveBarcode) return;
    const attempt = (scans.current.get(key) ?? 0) + 1;
    scans.current.set(key, attempt);
    updateRow(key, { resolving: true, issue: undefined });

    let answer: BarcodeAnswer;
    try {
      answer = await resolveBarcode(code);
    } catch {
      answer = { name: null, status: 'failed' };
    }
    // A newer scan or retry of this food, or the food is gone: this answer is stale.
    if (!mounted.current || scans.current.get(key) !== attempt) return;
    const { name } = answer;
    const issue: ScanIssue | undefined =
      name !== null ? undefined : answer.status === 'found' ? 'not_found' : answer.status;
    setRows((current) =>
      current.map((row) => {
        if (row.key !== key) return row;
        if (row.nameTouched) return { ...row, resolving: false };
        return { ...row, resolving: false, name: name ?? row.name, issue };
      }),
    );
  }

  function showProductFor(row: FoodRow): (() => void) | undefined {
    const code = row.barcode;
    const { showProduct } = props;
    if (code === undefined || !showProduct) return undefined;
    return () => showProduct(code);
  }

  function retryFor(row: FoodRow): (() => void) | undefined {
    const code = row.barcode;
    if (row.issue !== 'failed' || code === undefined) return undefined;
    return () => void resolve(row.key, code);
  }

  async function submit() {
    const input: MealInput = {
      eatenAt,
      mealType,
      items: rows.map((row) =>
        row.barcode === undefined
          ? { name: row.name, portion: row.portion }
          : { name: row.name, portion: row.portion, barcode: row.barcode },
      ),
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
        {initial ? t('mealForm.editTitle') : t('mealForm.title')}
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
          onChangeName={(name) => updateRow(row.key, { name, nameTouched: true, issue: undefined })}
          onPickSuggestion={(name) =>
            // A suggestion is a food from the history, not this product (FR-015).
            updateRow(row.key, {
              name,
              barcode: undefined,
              nameTouched: true,
              issue: undefined,
              resolving: false,
            })
          }
          onChangePortion={(portion) => updateRow(row.key, { portion })}
          onRemove={rows.length > 1 || canDelete ? () => removeRow(row.key) : undefined}
          searchSuggestions={props.searchSuggestions}
          hideSuggestion={props.hideSuggestion}
          onScan={canScan ? () => void scan(row.key) : undefined}
          resolving={row.resolving}
          scanNotice={row.issue ? t(ISSUE_TEXT[row.issue]) : null}
          onRetry={retryFor(row)}
          onShowProduct={showProductFor(row)}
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

      {confirming !== null && (
        <ConfirmPanel
          message={
            confirming === 'delete'
              ? t('mealForm.deleteQuestion')
              : t('mealForm.removeLastQuestion')
          }
          confirmLabel={t('mealForm.deleteConfirm')}
          busy={deleting}
          onConfirm={() => void deleteMeal()}
          onCancel={() => setConfirming(null)}
        />
      )}

      <View style={styles.actions}>
        {canDelete && (
          <SecondaryButton label={t('mealForm.delete')} onPress={() => setConfirming('delete')} />
        )}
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
