import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { ArchiveActions } from '@/components/archive-actions';
import { IngredientRow } from '@/components/ingredient-row';
import { LengthCounter } from '@/components/length-counter';
import { OffBreakdown } from '@/components/off-breakdown';
import { DomainError } from '@/domain/errors';
import type { OffIngredientPart } from '@/domain/off-ingredients';
import {
  parseQuantity,
  RECIPE_NAME_MAX,
  RECIPE_NOTES_MAX,
  type RecipeInput,
  type Unit,
  validateRecipe,
} from '@/domain/recipe';
import { errorText, t } from '@/i18n';
import type { BreakdownResult, EnsureBreakdown } from '@/services/ensure-breakdown';
import type { ScanAnswer } from '@/services/scan-result';
import type { IngredientSuggestion } from '@/storage/repositories/ingredient-repository';
import type { Recipe } from '@/storage/repositories/recipe-repository';

interface Props {
  /** Present when editing a saved recipe. */
  initial?: Recipe;
  /** Opened from a dish of a meal: editing does not change that meal (FR-020). */
  fromMeal?: boolean;
  searchIngredients: (text: string) => Promise<IngredientSuggestion[]>;
  save: (input: RecipeInput) => Promise<void>;
  onSaved: () => void;
  onCancel: () => void;
  /** US5.1: "Desactivar" a saved recipe; then `onArchived` closes the form. */
  archive?: () => Promise<void>;
  onArchived?: () => void;
  /** Opens the scanner for an ingredient (US4.1); resolves with the panel's answer or null. */
  scanBarcode?: () => Promise<ScanAnswer | null>;
  /** Saved breakdown of a code, looked up once if allowed (FR-026, FR-027). */
  ensureBreakdown?: EnsureBreakdown;
}

/** What a row shows of a scanned product's breakdown. */
type BreakdownView =
  | { status: 'loading' }
  | {
      status: 'shown';
      parts: OffIngredientPart[] | null;
      ingredientsText: string | null;
      /** A lookup failed or never happened: "Volver a consultar" (FR-027). */
      canRequery: boolean;
      /** Open Food Facts does not know the code. */
      notFound?: boolean;
    };

interface Row {
  key: number;
  name: string;
  /** Set while the row is a catalog ingredient picked or loaded as is. */
  ingredientId?: string;
  /** Code of a scanned product (US4). */
  barcode?: string;
  /** The catalog ingredient is deactivated (US6.4); dropped when the row changes ingredient. */
  archived?: boolean;
  breakdown?: BreakdownView;
  quantity: string;
  unit: Unit;
}

function toView(result: BreakdownResult): BreakdownView {
  if (result.status === 'missing') {
    return { status: 'shown', parts: null, ingredientsText: null, canRequery: true };
  }
  const notFound = result.status === 'failed' && result.reason === 'not_found';
  return {
    status: 'shown',
    parts: result.status === 'available' ? result.parts : null,
    ingredientsText: result.product?.ingredientsText ?? null,
    canRequery: result.status === 'failed' && !notFound,
    notFound,
  };
}

/** "1.5" → "1,5": the decimal mark the user types (research R11). */
function showNumber(value: number | null): string {
  return value === null ? '' : String(value).replace('.', ',');
}

function initialRows(recipe: Recipe | undefined): Row[] {
  if (!recipe) return [{ key: 0, name: '', quantity: '', unit: 'g' }];
  return recipe.ingredients.map((line, key) => {
    const row: Row = {
      key,
      name: line.name,
      ingredientId: line.ingredientId,
      archived: line.archived,
      quantity: showNumber(line.amount?.quantity ?? null),
      unit: line.amount?.unit ?? 'g',
    };
    if (line.barcode !== null) {
      row.barcode = line.barcode;
      row.breakdown = { status: 'loading' };
    }
    return row;
  });
}

function isBlank(row: Row): boolean {
  return row.name.trim() === '' && row.quantity.trim() === '' && row.barcode === undefined;
}

/** Turns the form into the input; amount errors are thrown as DomainError (research R11). */
function toInput(name: string, rows: Row[], finalWeight: string, notes: string): RecipeInput {
  const ingredients = rows
    .filter((row) => !isBlank(row))
    .map((row) => {
      const quantity = parseQuantity(row.quantity);
      return {
        ingredient:
          row.ingredientId !== undefined
            ? { kind: 'existing' as const, id: row.ingredientId }
            : row.barcode === undefined
              ? { kind: 'new' as const, name: row.name }
              : { kind: 'new' as const, name: row.name, barcode: row.barcode },
        amount: quantity === null ? null : { quantity, unit: row.unit },
      };
    });
  let finalWeightG: number | null;
  try {
    finalWeightG = parseQuantity(finalWeight);
  } catch {
    throw new DomainError('recipe.finalWeightInvalid');
  }
  return { name, ingredients, finalWeightG, notes };
}

/** US1 and US4: name, ingredients (typed or scanned) with optional amounts, weight and notes. */
export function RecipeFormScreen(props: Props) {
  const { initial, ensureBreakdown, scanBarcode } = props;
  const [name, setName] = useState(initial?.name ?? '');
  const [rows, setRows] = useState<Row[]>(() => initialRows(initial));
  const nextKey = useRef(rows.length);
  const [finalWeight, setFinalWeight] = useState(showNumber(initial?.finalWeightG ?? null));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const mounted = useRef(true);

  /** Asks for the breakdown of a row's code; an answer for a row that changed is dropped. */
  async function showBreakdown(
    key: number,
    code: string,
    options?: { force?: boolean; offline?: boolean },
  ) {
    if (!ensureBreakdown) return;
    let view: BreakdownView;
    try {
      view = toView(await ensureBreakdown(code, options));
    } catch {
      view = {
        status: 'shown',
        parts: null,
        ingredientsText: null,
        canRequery: options?.offline !== true,
      };
    }
    if (!mounted.current) return;
    setRows((current) =>
      current.map((row) =>
        row.key === key && row.barcode === code ? { ...row, breakdown: view } : row,
      ),
    );
  }

  useEffect(() => {
    mounted.current = true;
    // A saved recipe shows what is stored, without connecting: only adding looks up (FR-026).
    for (const row of initialRows(initial)) {
      if (row.barcode !== undefined) void showBreakdown(row.key, row.barcode, { offline: true });
    }
    return () => {
      mounted.current = false;
    };
    // Only once, for the rows the form started with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateRow(key: number, change: Partial<Row>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }

  /** US4.1: the scanned code becomes this ingredient, with the panel's name (FR-009). */
  async function scan(key: number) {
    if (!scanBarcode) return;
    const answer = await scanBarcode();
    if (answer === null || !mounted.current) return;
    setRows((current) =>
      current.map((row) =>
        row.key === key
          ? {
              ...row,
              name: answer.name ?? row.name,
              ingredientId: undefined,
              barcode: answer.code,
              breakdown: { status: 'loading' },
            }
          : row,
      ),
    );
    await showBreakdown(key, answer.code);
  }

  function requery(key: number, code: string) {
    updateRow(key, { breakdown: { status: 'loading' } });
    void showBreakdown(key, code, { force: true });
  }

  function changeName(key: number, text: string) {
    // Typing over a catalog ingredient makes a new one; a product keeps its code and the text
    // becomes my name for it (spec 3 Edge Cases).
    updateRow(key, { name: text, ingredientId: undefined, archived: undefined });
  }

  function pick(key: number, suggestion: IngredientSuggestion) {
    if (suggestion.kind === 'food') {
      updateRow(key, {
        name: suggestion.name,
        archived: undefined,
        ingredientId: undefined,
        barcode: undefined,
        breakdown: undefined,
      });
      return;
    }
    if (suggestion.barcode === undefined) {
      updateRow(key, {
        name: suggestion.name,
        archived: undefined,
        ingredientId: suggestion.id,
        barcode: undefined,
        breakdown: undefined,
      });
      return;
    }
    // A catalog product added to the recipe: its breakdown may be looked up (FR-026).
    const code = suggestion.barcode;
    updateRow(key, {
      name: suggestion.name,
      archived: undefined,
      ingredientId: suggestion.id,
      barcode: code,
      breakdown: { status: 'loading' },
    });
    void showBreakdown(key, code);
  }

  async function submit() {
    let input: RecipeInput;
    try {
      input = toInput(name, rows, finalWeight, notes);
      validateRecipe(input);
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
      // Nothing is lost: the form keeps every field.
      setError(failure instanceof DomainError ? errorText(failure.code) : t('recipe.saveError'));
      setSaving(false);
      return;
    }
    setSaving(false);
    props.onSaved();
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.title}>
        {initial ? t('recipe.editTitle') : t('recipe.title')}
      </Text>
      {props.fromMeal === true && <Text style={styles.notice}>{t('recipe.fromMealNotice')}</Text>}

      <View style={styles.field}>
        <Text style={styles.section}>{t('recipe.name')}</Text>
        <TextInput
          accessibilityLabel={t('recipe.name')}
          value={name}
          onChangeText={setName}
          maxLength={RECIPE_NAME_MAX}
          autoCapitalize="sentences"
          style={styles.input}
        />
        <LengthCounter length={name.length} max={RECIPE_NAME_MAX} />
      </View>

      <Text style={styles.section}>{t('recipe.ingredientsSection')}</Text>
      {rows.map((row, index) => (
        <IngredientRow
          key={row.key}
          index={index}
          name={row.name}
          quantity={row.quantity}
          unit={row.unit}
          archived={row.archived}
          onChangeName={(text) => changeName(row.key, text)}
          onPick={(suggestion) => pick(row.key, suggestion)}
          onChangeQuantity={(quantity) => updateRow(row.key, { quantity })}
          onChangeUnit={(unit) => updateRow(row.key, { unit })}
          onRemove={
            rows.length > 1
              ? () => setRows((current) => current.filter((r) => r.key !== row.key))
              : undefined
          }
          searchSuggestions={props.searchIngredients}
          onScan={scanBarcode ? () => void scan(row.key) : undefined}
        >
          {row.barcode !== undefined && row.breakdown?.status === 'loading' && (
            <Text style={styles.loading}>{t('recipe.breakdownLoading')}</Text>
          )}
          {row.breakdown?.status === 'shown' && row.breakdown.notFound === true && (
            <Text style={styles.loading}>{t('product.refreshNotFound')}</Text>
          )}
          {row.barcode !== undefined && row.breakdown?.status === 'shown' && (
            <OffBreakdown
              parts={row.breakdown.parts}
              ingredientsText={row.breakdown.ingredientsText}
              onRequery={
                row.breakdown.canRequery
                  ? () => row.barcode !== undefined && requery(row.key, row.barcode)
                  : undefined
              }
            />
          )}
        </IngredientRow>
      ))}
      <SecondaryButton
        label={t('recipe.addIngredient')}
        onPress={() =>
          setRows((current) => [
            ...current,
            { key: nextKey.current++, name: '', quantity: '', unit: 'g' },
          ])
        }
      />

      <View style={styles.field}>
        <Text style={styles.section}>{t('recipe.finalWeight')}</Text>
        <TextInput
          accessibilityLabel={t('recipe.finalWeight')}
          value={finalWeight}
          onChangeText={setFinalWeight}
          keyboardType="decimal-pad"
          maxLength={12}
          style={styles.input}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.section}>{t('recipe.notes')}</Text>
        <TextInput
          accessibilityLabel={t('recipe.notes')}
          value={notes}
          onChangeText={setNotes}
          maxLength={RECIPE_NOTES_MAX}
          multiline
          style={styles.notesInput}
        />
        <LengthCounter length={notes.length} max={RECIPE_NOTES_MAX} />
      </View>

      {error !== null && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}

      <View style={styles.actions}>
        <SecondaryButton label={t('recipe.cancel')} onPress={props.onCancel} />
        <PrimaryButton label={t('recipe.save')} onPress={() => void submit()} disabled={saving} />
      </View>
      {initial && props.archive && (
        <ArchiveActions
          name={initial.name}
          archived={false}
          archiveMessage={t('recipes.deactivateQuestion', { name: initial.name })}
          onArchive={async () => {
            await props.archive?.();
            props.onArchived?.();
          }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: { fontSize: 14, color: '#555555' },
  content: { padding: 16, gap: 16 },
  title: { fontSize: 22, fontWeight: '600' },
  notice: { fontSize: 16, padding: 12, borderRadius: 8, backgroundColor: '#E8F0F6' },
  section: { fontSize: 14, fontWeight: '600' },
  field: { gap: 4 },
  input: { minHeight: 48, fontSize: 16, borderBottomWidth: StyleSheet.hairlineWidth },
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
});
