import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { OffIngredientPart } from '@/domain/off-ingredients';
import { t } from '@/i18n';

interface Props {
  /** null = "Desglose no disponible" (FR-023, FR-027). */
  parts: OffIngredientPart[] | null;
  /** Open Food Facts ingredient text, shown when there is no breakdown. */
  ingredientsText: string | null;
  /** "Volver a consultar": only when a lookup may be tried again (FR-027). */
  onRequery?: () => void;
}

const INDENT = 16;

/** "en:sugar" → "sugar": an Open Food Facts id without its language prefix. */
function idName(offId: string | null): string {
  return offId === null ? '' : offId.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ');
}

/** "6.5" → "6,5"; at most one decimal: Open Food Facts gives estimates. */
function showPercent(value: number): string {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

/** Never "0 %": it would read as "does not contain" (FR-023, constitution VI). */
function partLabel(part: OffIngredientPart): string {
  const name = part.text ?? idName(part.offId);
  const value = part.percentEstimate;
  if (value === null || value === 0) return name;
  const shown = showPercent(value);
  return shown === '0'
    ? t('breakdown.partBelowPercent', { name, percent: '0,1' })
    : t('breakdown.partWithPercent', { name, percent: shown });
}

/**
 * Breakdown of a scanned product as a tree indented by depth, with Open Food Facts attribution.
 * Without a breakdown it never says the product has no ingredients (constitution VI).
 */
export function OffBreakdown({ parts, ingredientsText, onRequery }: Props) {
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{t('breakdown.title')}</Text>
      {parts === null ? (
        <>
          <Text style={styles.unavailable}>{t('breakdown.unavailable')}</Text>
          {ingredientsText !== null && <Text style={styles.text}>{ingredientsText}</Text>}
        </>
      ) : (
        parts.map((part) => {
          const label = partLabel(part);
          return (
            <View
              key={part.position}
              testID={`breakdown-part-${part.position}`}
              accessible
              accessibilityLabel={label}
              style={[styles.part, { paddingLeft: part.depth * INDENT }]}
            >
              <Text>{label}</Text>
            </View>
          );
        })
      )}
      {onRequery && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('breakdown.requery')}
          onPress={onRequery}
          style={styles.link}
        >
          <Text style={styles.linkText}>{t('breakdown.requery')}</Text>
        </Pressable>
      )}
      {/* Attribution only when some Open Food Facts data is shown (ODbL). */}
      {(parts !== null || ingredientsText !== null) && (
        <Text style={styles.attribution}>{t('product.attribution')}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 4, padding: 8, borderRadius: 8, backgroundColor: '#F2F5F8' },
  title: { fontSize: 14, fontWeight: '600' },
  part: { minHeight: 24, justifyContent: 'center' },
  unavailable: { fontSize: 15, fontStyle: 'italic' },
  text: { fontSize: 14, color: '#333333' },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: '#1F5F8B', fontSize: 16, fontWeight: '600' },
  attribution: { fontSize: 12, color: '#555555' },
});
