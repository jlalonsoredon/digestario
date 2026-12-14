import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FOOD_NAME_MAX } from '@/domain/meal';
import { UNITS, type Unit } from '@/domain/recipe';
import { t } from '@/i18n';
import type { IngredientSuggestion } from '@/storage/repositories/ingredient-repository';

interface Props {
  index: number;
  name: string;
  /** As typed: parsed on save (research R11). */
  quantity: string;
  unit: Unit;
  onChangeName: (name: string) => void;
  onPick: (suggestion: IngredientSuggestion) => void;
  onChangeQuantity: (quantity: string) => void;
  onChangeUnit: (unit: Unit) => void;
  /** Absent on the first row. */
  onMoveUp?: () => void;
  /** Absent on the last row. */
  onMoveDown?: () => void;
  onRemove?: () => void;
  /** Catalog ingredients first, then history foods (FR-008). */
  searchSuggestions: (text: string) => Promise<IngredientSuggestion[]>;
}

const SUGGESTION_LIMIT = 5;

/** One ingredient of a recipe: name with suggestions, optional amount, order and removal. */
export function IngredientRow(props: Props) {
  const number = props.index + 1;
  // Buttons name the ingredient; an unnamed row is named by its number (research R9).
  const label = props.name.trim() === '' ? String(number) : props.name.trim();
  const [suggestions, setSuggestions] = useState<IngredientSuggestion[]>([]);
  const lastSearch = useRef(0);

  function changeName(text: string) {
    props.onChangeName(text);
    const search = ++lastSearch.current;
    props.searchSuggestions(text).then(
      (found) => {
        if (search === lastSearch.current) setSuggestions(found.slice(0, SUGGESTION_LIMIT));
      },
      () => {
        if (search === lastSearch.current) setSuggestions([]);
      },
    );
  }

  function pick(suggestion: IngredientSuggestion) {
    lastSearch.current += 1; // drop answers still on their way
    setSuggestions([]);
    props.onPick(suggestion);
  }

  return (
    <View testID={`ingredient-row-${props.index}`} style={styles.row}>
      <View style={styles.line}>
        <TextInput
          accessibilityLabel={t('recipe.ingredientName', { number })}
          placeholder={t('recipe.ingredientPlaceholder')}
          value={props.name}
          onChangeText={changeName}
          maxLength={FOOD_NAME_MAX}
          autoCapitalize="sentences"
          style={styles.name}
        />
        {props.onRemove && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('recipe.removeIngredient', { name: label })}
            onPress={props.onRemove}
            style={styles.icon}
          >
            <Text style={styles.iconText}>×</Text>
          </Pressable>
        )}
      </View>

      {suggestions.length > 0 && (
        <View accessibilityLabel={t('recipe.suggestions')} style={styles.suggestions}>
          {suggestions.map((suggestion) => (
            <Pressable
              key={suggestion.kind === 'ingredient' ? suggestion.id : `food:${suggestion.name}`}
              accessibilityRole="button"
              accessibilityLabel={suggestion.name}
              onPress={() => pick(suggestion)}
              style={styles.suggestion}
            >
              <Text>{suggestion.name}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.line}>
        <TextInput
          accessibilityLabel={t('recipe.quantity', { name: label })}
          placeholder={t('recipe.quantityPlaceholder')}
          value={props.quantity}
          onChangeText={props.onChangeQuantity}
          keyboardType="decimal-pad"
          maxLength={12}
          style={styles.quantity}
        />
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('recipe.unit', { name: label })}
          style={styles.units}
        >
          {UNITS.map((unit) => {
            const selected = props.unit === unit;
            return (
              <Pressable
                key={unit}
                accessibilityRole="radio"
                accessibilityLabel={t(`unit.${unit}`)}
                accessibilityState={{ checked: selected }}
                onPress={() => props.onChangeUnit(unit)}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={selected ? styles.chipTextSelected : undefined}>
                  {t(`unit.${unit}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.order}>
        {props.onMoveUp && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('recipe.moveUp', { name: label })}
            onPress={props.onMoveUp}
            style={styles.icon}
          >
            <Text style={styles.iconText}>↑</Text>
          </Pressable>
        )}
        {props.onMoveDown && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('recipe.moveDown', { name: label })}
            onPress={props.onMoveDown}
            style={styles.icon}
          >
            <Text style={styles.iconText}>↓</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, minHeight: 48, fontSize: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  quantity: {
    width: 96,
    minHeight: 48,
    fontSize: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  units: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  chip: {
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipSelected: { backgroundColor: '#1F5F8B', borderColor: '#1F5F8B' },
  chipTextSelected: { color: '#FFFFFF' },
  order: { flexDirection: 'row', gap: 8 },
  icon: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 22, color: '#1F5F8B' },
  suggestions: { gap: 4 },
  suggestion: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
});
