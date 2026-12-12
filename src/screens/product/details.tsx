import { StyleSheet, Text, View } from 'react-native';

import type { OffProduct } from '@/domain/off-product';
import { t, tagLabel, type TextKey } from '@/i18n';

/** Tag list as text: absent is "Sin información", empty is "no indica ninguno" (FR-028). */
export function tags(list: string[] | null): string {
  if (list === null) return t('product.noInformation');
  if (list.length === 0) return t('product.noneListed');
  return list.map(tagLabel).join(', ');
}

export function Field({ label, value }: { label: TextKey; value: string | null }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{t(label)}</Text>
      <Text style={styles.value}>{value ?? t('product.noInformation')}</Text>
    </View>
  );
}

/** Ingredients, allergens, traces and the ODbL attribution (FR-027, FR-028, FR-037). */
export function ProductComposition({ product }: { product: OffProduct }) {
  return (
    <>
      <Field label="product.ingredients" value={product.ingredientsText} />
      <Field label="product.allergens" value={tags(product.allergens)} />
      <Field label="product.traces" value={tags(product.traces)} />
      <Text style={styles.attribution}>{t('product.attribution')}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  field: { gap: 2 },
  label: { fontSize: 14, fontWeight: '600', color: '#555' },
  value: { fontSize: 17, lineHeight: 24 },
  attribution: { fontSize: 14, color: '#555', marginTop: 8 },
});
