import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { DishIngredient, DishSnapshot } from '@/domain/dish';
import type { Amount } from '@/domain/recipe';
import { t } from '@/i18n';
import type { IngredientSuggestion } from '@/storage/repositories/ingredient-repository';

import { OffBreakdown } from './off-breakdown';

interface Props {
  /** Name of the dish in the meal. */
  name: string;
  dish: DishSnapshot;
  /** Present only while the recipe is active (FR-020). */
  onShowRecipe?: () => void;
  /** Opens the product sheet of a scanned ingredient (FR-021). */
  onShowProduct?: (barcode: string) => void;
  /** US3: adjusting the copy in this meal. Without them the panel is read only. */
  onRemoveIngredient?: (index: number) => void;
  onAddIngredient?: (line: DishIngredient) => void;
  onScanIngredient?: () => void;
  searchIngredients?: (text: string) => Promise<IngredientSuggestion[]>;
}

const SEARCH_MIN = 2;

/** "1.5" → "1,5". */
function showNumber(value: number): string {
  return String(value).replace('.', ',');
}

/** "200 g", "1,5 unidades". */
export function formatAmount(amount: Amount): string {
  const unit =
    amount.unit === 'unit' && amount.quantity === 1 ? t('unit.unitOne') : t(`unit.${amount.unit}`);
  return `${showNumber(amount.quantity)} ${unit}`;
}

/**
 * FR-018: the copy of a dish, folded by default, with the copied breakdown of scanned products
 * (US2.6). With the US3 actions, ingredients can be removed (never the last) or added.
 */
export function DishPanel(props: Props) {
  const { name, dish, onShowRecipe, onShowProduct, onRemoveIngredient, onAddIngredient } = props;
  const [expanded, setExpanded] = useState(false);
  const [newName, setNewName] = useState('');
  const [suggestions, setSuggestions] = useState<IngredientSuggestion[]>([]);
  const searchId = useRef(0);
  const canRemove = onRemoveIngredient !== undefined && dish.ingredients.length > 1;

  async function changeNewName(text: string) {
    setNewName(text);
    const id = ++searchId.current;
    if (!props.searchIngredients || text.trim().length < SEARCH_MIN) {
      setSuggestions([]);
      return;
    }
    const found = await props.searchIngredients(text.trim());
    if (id === searchId.current) setSuggestions(found);
  }

  function add(line: DishIngredient) {
    onAddIngredient?.(line);
    searchId.current += 1;
    setNewName('');
    setSuggestions([]);
  }

  function addTyped() {
    const typed = newName.trim();
    if (typed === '') return;
    add({ ingredientId: null, name: typed, barcode: null, amount: null, off: null });
  }

  function addSuggestion(suggestion: IngredientSuggestion) {
    add(
      suggestion.kind === 'ingredient'
        ? {
            ingredientId: suggestion.id,
            name: suggestion.name,
            barcode: suggestion.barcode ?? null,
            amount: null,
            off: null,
          }
        : { ingredientId: null, name: suggestion.name, barcode: null, amount: null, off: null },
    );
  }

  return (
    <View style={styles.panel}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('dish.toggle', { name })}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((open) => !open)}
        style={styles.toggle}
      >
        <Text style={styles.toggleText}>
          {expanded ? '▾ ' : '▸ '}
          {t('dish.toggle', { name })}
        </Text>
      </Pressable>

      {dish.modified && <Text style={styles.modified}>{t('dish.modified')}</Text>}

      {expanded && (
        <View style={styles.body}>
          {dish.ingredients.map((line, index) => (
            <View key={`${line.ingredientId}-${index}`} style={styles.ingredient}>
              <View style={styles.line}>
                <Text style={styles.name}>{line.name}</Text>
                {line.amount !== null && <Text>{formatAmount(line.amount)}</Text>}
                {canRemove && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('dish.removeIngredient', { name: line.name })}
                    onPress={() => onRemoveIngredient(index)}
                    style={styles.icon}
                  >
                    <Text style={styles.iconText}>×</Text>
                  </Pressable>
                )}
              </View>
              {line.barcode !== null && (
                <>
                  <OffBreakdown
                    parts={line.off?.breakdown ?? null}
                    ingredientsText={line.off?.ingredientsText ?? null}
                  />
                  {onShowProduct && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('dish.showProduct', { name: line.name })}
                      onPress={() => line.barcode !== null && onShowProduct(line.barcode)}
                      style={styles.link}
                    >
                      <Text style={styles.linkText}>{t('dish.showProductShort')}</Text>
                    </Pressable>
                  )}
                </>
              )}
            </View>
          ))}
          {onAddIngredient && (
            <View style={styles.add}>
              <View style={styles.line}>
                <TextInput
                  accessibilityLabel={t('dish.newIngredient', { name })}
                  placeholder={t('dish.newIngredientPlaceholder')}
                  value={newName}
                  onChangeText={(text) => void changeNewName(text)}
                  onSubmitEditing={addTyped}
                  style={styles.input}
                />
                {props.onScanIngredient && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('dish.scan', { name })}
                    onPress={props.onScanIngredient}
                    style={styles.icon}
                  >
                    <Text style={styles.linkText}>{t('dish.scanShort')}</Text>
                  </Pressable>
                )}
              </View>
              {suggestions.map((suggestion) => (
                <Pressable
                  key={suggestion.kind === 'ingredient' ? suggestion.id : `food-${suggestion.name}`}
                  accessibilityRole="button"
                  accessibilityLabel={suggestion.name}
                  onPress={() => addSuggestion(suggestion)}
                  style={styles.suggestion}
                >
                  <Text>{suggestion.name}</Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('dish.add')}
                onPress={addTyped}
                style={styles.link}
              >
                <Text style={styles.linkText}>{t('dish.add')}</Text>
              </Pressable>
            </View>
          )}
          {dish.finalWeightG !== null && (
            <Text style={styles.weight}>
              {t('dish.finalWeight', { grams: showNumber(dish.finalWeightG) })}
            </Text>
          )}
          {onShowRecipe && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('dish.showRecipe')}
              onPress={onShowRecipe}
              style={styles.link}
            >
              <Text style={styles.linkText}>{t('dish.showRecipe')}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 4 },
  toggle: { minHeight: 44, justifyContent: 'center' },
  toggleText: { color: '#1F5F8B', fontSize: 16, fontWeight: '600' },
  body: { gap: 6, paddingLeft: 16 },
  ingredient: { gap: 4 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontSize: 16 },
  weight: { color: '#555555' },
  modified: { color: '#555555', fontStyle: 'italic' },
  icon: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 22, color: '#1F5F8B' },
  add: { gap: 4 },
  input: { flex: 1, minHeight: 48, fontSize: 16, borderBottomWidth: 1, borderColor: '#999999' },
  suggestion: { minHeight: 44, justifyContent: 'center', paddingLeft: 8 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: '#1F5F8B', fontSize: 16, fontWeight: '600' },
});
