import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { DishSnapshot } from '@/domain/dish';
import type { Amount } from '@/domain/recipe';
import { t } from '@/i18n';

import { OffBreakdown } from './off-breakdown';

interface Props {
  /** Name of the dish in the meal. */
  name: string;
  dish: DishSnapshot;
  /** Present only while the recipe is active (FR-020). */
  onShowRecipe?: () => void;
  /** Opens the product sheet of a scanned ingredient (FR-021). */
  onShowProduct?: (barcode: string) => void;
}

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
 * (US2.6). Read only until US3 adds adjustments.
 */
export function DishPanel({ name, dish, onShowRecipe, onShowProduct }: Props) {
  const [expanded, setExpanded] = useState(false);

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

      {expanded && (
        <View style={styles.body}>
          {dish.ingredients.map((line, index) => (
            <View key={`${line.ingredientId}-${index}`} style={styles.ingredient}>
              <View style={styles.line}>
                <Text style={styles.name}>{line.name}</Text>
                {line.amount !== null && <Text>{formatAmount(line.amount)}</Text>}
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
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: '#1F5F8B', fontSize: 16, fontWeight: '600' },
});
