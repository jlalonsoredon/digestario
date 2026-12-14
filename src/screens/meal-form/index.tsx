import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { SecondaryButton } from '@/components/buttons';
import { ConfirmPanel } from '@/components/confirm-panel';
import { DateTimeField } from '@/components/date-time-field';
import { DishPanel } from '@/components/dish-panel';
import { FoodItemInput } from '@/components/food-item-input';
import { LengthCounter } from '@/components/length-counter';
import { Select, type SelectOption } from '@/components/select';
import {
  addDishIngredient,
  type DishIngredient,
  type DishSnapshot,
  offCopyOf,
  type OffCopy,
  removeDishIngredient,
} from '@/domain/dish';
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
import type { ScanAnswer, ScanTarget } from '@/services/scan-result';
import type { BreakdownResult } from '@/services/ensure-breakdown';
import type { IngredientSuggestion } from '@/storage/repositories/ingredient-repository';
import type { Meal } from '@/storage/repositories/meal-repository';
import type { MealSuggestion } from '@/storage/repositories/suggestion-repository';

interface Props {
  /** Present when editing a saved meal (FR-024). */
  initial?: Meal;
  initialTime: RecordedTime;
  now: () => Instant;
  /** Device zone and offset for a picked instant. */
  toRecordedTime: (utc: Instant) => RecordedTime;
  searchSuggestions: (text: string) => Promise<(string | MealSuggestion)[]>;
  /** Builds the copy of a recipe picked for a food (spec 3, research R4). */
  loadDish?: (recipeId: string) => Promise<DishSnapshot>;
  /** Opens an active recipe from its dish (FR-020). */
  showRecipe?: (recipeId: string) => void;
  hideSuggestion?: (name: string) => Promise<void>;
  save: (input: MealInput) => Promise<void>;
  onSaved: () => void;
  onCancel?: () => void;
  /** Present when editing: deletes the meal for good (FR-026). */
  deleteRecord?: () => Promise<void>;
  onDeleted?: () => void;
  /** Opens the scanner; resolves with the panel's answer, or null if cancelled (FR-039). */
  scanBarcode?: (target?: ScanTarget) => Promise<ScanAnswer | null>;
  /** Catalog suggestions for adding an ingredient to a dish (spec 3, US3.2). */
  searchIngredients?: (text: string) => Promise<IngredientSuggestion[]>;
  /** Saved product data of a code added to a dish, looked up once if allowed (FR-026). */
  ensureBreakdown?: (barcode: string) => Promise<BreakdownResult>;
  /** Opens the product sheet of a code (FR-027). */
  showProduct?: (code: string) => void;
}

interface FoodRow {
  key: number;
  name: string;
  portion: Portion | null;
  /** Code the food was filled from (FR-013). */
  barcode?: string;
  /** The recipe copy of a dish (spec 3); dropped when the name is typed over. */
  dish?: DishSnapshot;
  /** Whether the dish's recipe is still active (FR-020). */
  recipeActive?: boolean;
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
    dish: item.dish,
    recipeActive: item.recipe?.active,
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
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { scanBarcode } = props;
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

  /** The scanner hands back the code, with the name to put in or none (FR-039, FR-040). */
  async function scan(key: number) {
    if (!scanBarcode) return;
    const answer = await scanBarcode();
    if (answer === null || !mounted.current) return;
    const { code, name } = answer;
    // A scanned product replaces a dish: the food is no longer the recipe (spec 3).
    updateRow(
      key,
      name === null ? { barcode: code, dish: undefined } : { barcode: code, name, dish: undefined },
    );
  }

  function showProductFor(row: FoodRow): (() => void) | undefined {
    const code = row.barcode;
    const { showProduct } = props;
    if (code === undefined || !showProduct) return undefined;
    return () => showProduct(code);
  }

  /** US3: this meal's copy of the row's dish, changed by `change`. */
  function changeDish(key: number, change: (dish: DishSnapshot) => DishSnapshot) {
    setRows((current) =>
      current.map((row) =>
        row.key === key && row.dish !== undefined ? { ...row, dish: change(row.dish) } : row,
      ),
    );
  }

  function removeFromDish(key: number, index: number) {
    const dish = rows.find((row) => row.key === key)?.dish;
    if (dish === undefined) return;
    try {
      updateRow(key, { dish: removeDishIngredient(dish, index) });
    } catch (failure) {
      // The panel hides "Quitar" on the last one; this only guards it (US3.5).
      if (failure instanceof DomainError) setError(errorText(failure.code));
      else throw failure;
    }
  }

  /** A product added to a dish takes its saved data, as the copy does (FR-016, FR-026). */
  async function offFor(barcode: string): Promise<OffCopy | null> {
    if (!props.ensureBreakdown) return null;
    try {
      const result = await props.ensureBreakdown(barcode);
      if (result.status === 'available') return offCopyOf(result.product, result.parts);
      if (result.status === 'missing' || result.product === null) return null;
      return offCopyOf(result.product, null);
    } catch {
      return null;
    }
  }

  async function addToDish(key: number, line: DishIngredient) {
    const off = line.barcode === null ? null : await offFor(line.barcode);
    if (!mounted.current) return;
    changeDish(key, (dish) => addDishIngredient(dish, { ...line, off }));
  }

  /** US3.2, FR-022: "Añadir al plato" from the scanner. */
  async function scanForDish(key: number) {
    if (!scanBarcode) return;
    const answer = await scanBarcode('dish');
    if (answer === null || !mounted.current) return;
    await addToDish(key, {
      ingredientId: null,
      // Without a name from the panel the code stands for it.
      name: answer.name ?? answer.code,
      barcode: answer.code,
      amount: null,
      off: null,
    });
  }

  /** Spec 3, US2.2: a picked recipe brings its copy; if it cannot be built the food stays loose. */
  async function pickRecipe(key: number, recipe: { id: string; name: string }) {
    updateRow(key, { name: recipe.name, barcode: undefined, dish: undefined });
    if (!props.loadDish) return;
    try {
      const dish = await props.loadDish(recipe.id);
      if (!mounted.current) return;
      setRows((current) =>
        current.map((row) =>
          // Only if the name was not typed over meanwhile.
          row.key === key && row.name === recipe.name ? { ...row, dish, recipeActive: true } : row,
        ),
      );
    } catch {
      if (mounted.current) setError(t('mealForm.dishLoadError'));
    }
  }

  async function submit() {
    const input: MealInput = {
      eatenAt,
      mealType,
      items: rows.map((row) => {
        const item: MealInput['items'][number] = { name: row.name, portion: row.portion };
        if (row.barcode !== undefined) item.barcode = row.barcode;
        if (row.dish !== undefined) item.dish = row.dish;
        return item;
      }),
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
        <View key={row.key}>
          <FoodItemInput
            index={index}
            name={row.name}
            portion={row.portion}
            // Typing over a dish's name makes it a loose food (spec 3, Edge Cases).
            onChangeName={(name) => updateRow(row.key, { name, dish: undefined })}
            onPickSuggestion={(name) =>
              // A suggestion is a food from the history, not this product (FR-015).
              updateRow(row.key, { name, barcode: undefined, dish: undefined })
            }
            onPickRecipe={props.loadDish ? (recipe) => void pickRecipe(row.key, recipe) : undefined}
            onChangePortion={(portion) => updateRow(row.key, { portion })}
            onRemove={rows.length > 1 || canDelete ? () => removeRow(row.key) : undefined}
            searchSuggestions={props.searchSuggestions}
            hideSuggestion={props.hideSuggestion}
            onScan={scanBarcode ? () => void scan(row.key) : undefined}
            onShowProduct={showProductFor(row)}
          />
          {row.dish !== undefined && (
            <DishPanel
              name={row.name}
              dish={row.dish}
              onShowRecipe={
                row.recipeActive === true && props.showRecipe
                  ? () => {
                      const recipeId = row.dish?.recipeId;
                      if (recipeId !== undefined) props.showRecipe?.(recipeId);
                    }
                  : undefined
              }
              onShowProduct={props.showProduct}
              {...(props.searchIngredients
                ? {
                    searchIngredients: props.searchIngredients,
                    onRemoveIngredient: (index: number) => removeFromDish(row.key, index),
                    onAddIngredient: (line: DishIngredient) => void addToDish(row.key, line),
                    onScanIngredient: scanBarcode ? () => void scanForDish(row.key) : undefined,
                  }
                : {})}
            />
          )}
        </View>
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
