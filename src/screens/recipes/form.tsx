import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { IngredientRow } from '@/components/ingredient-row';
import { LengthCounter } from '@/components/length-counter';
import { DomainError } from '@/domain/errors';
import {
  parseQuantity,
  RECIPE_NAME_MAX,
  RECIPE_NOTES_MAX,
  type RecipeInput,
  type Unit,
  validateRecipe,
} from '@/domain/recipe';
import { errorText, t } from '@/i18n';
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
}

interface Row {
  key: number;
  name: string;
  /** Set while the row is a catalog ingredient picked or loaded as is. */
  ingredientId?: string;
  quantity: string;
  unit: Unit;
}

/** "1.5" → "1,5": the decimal mark the user types (research R11). */
function showNumber(value: number | null): string {
  return value === null ? '' : String(value).replace('.', ',');
}

function initialRows(recipe: Recipe | undefined): Row[] {
  if (!recipe) return [{ key: 0, name: '', quantity: '', unit: 'g' }];
  return recipe.ingredients.map((line, key) => ({
    key,
    name: line.name,
    ingredientId: line.ingredientId,
    quantity: showNumber(line.amount?.quantity ?? null),
    unit: line.amount?.unit ?? 'g',
  }));
}

function isBlank(row: Row): boolean {
  return row.name.trim() === '' && row.quantity.trim() === '';
}

/** Turns the form into the input; amount errors are thrown as DomainError (research R11). */
function toInput(name: string, rows: Row[], finalWeight: string, notes: string): RecipeInput {
  const ingredients = rows
    .filter((row) => !isBlank(row))
    .map((row) => {
      const quantity = parseQuantity(row.quantity);
      return {
        ingredient:
          row.ingredientId === undefined
            ? { kind: 'new' as const, name: row.name }
            : { kind: 'existing' as const, id: row.ingredientId },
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

/** US1: name, ingredients in order with optional amounts, final weight and notes. */
export function RecipeFormScreen(props: Props) {
  const { initial } = props;
  const [name, setName] = useState(initial?.name ?? '');
  const [rows, setRows] = useState<Row[]>(() => initialRows(initial));
  const nextKey = useRef(rows.length);
  const [finalWeight, setFinalWeight] = useState(showNumber(initial?.finalWeightG ?? null));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function updateRow(key: number, change: Partial<Row>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }

  function changeName(key: number, text: string) {
    // Typing over a catalog ingredient makes the row a new ingredient with that name.
    setRows((current) =>
      current.map((row) =>
        row.key === key ? { ...row, name: text, ingredientId: undefined } : row,
      ),
    );
  }

  function pick(key: number, suggestion: IngredientSuggestion) {
    updateRow(
      key,
      suggestion.kind === 'ingredient'
        ? { name: suggestion.name, ingredientId: suggestion.id }
        : { name: suggestion.name, ingredientId: undefined },
    );
  }

  function move(index: number, offset: -1 | 1) {
    setRows((current) => {
      const next = [...current];
      const [row] = next.splice(index, 1);
      if (row) next.splice(index + offset, 0, row);
      return next;
    });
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
          onChangeName={(text) => changeName(row.key, text)}
          onPick={(suggestion) => pick(row.key, suggestion)}
          onChangeQuantity={(quantity) => updateRow(row.key, { quantity })}
          onChangeUnit={(unit) => updateRow(row.key, { unit })}
          onMoveUp={index > 0 ? () => move(index, -1) : undefined}
          onMoveDown={index < rows.length - 1 ? () => move(index, 1) : undefined}
          onRemove={
            rows.length > 1
              ? () => setRows((current) => current.filter((r) => r.key !== row.key))
              : undefined
          }
          searchSuggestions={props.searchIngredients}
        />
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
