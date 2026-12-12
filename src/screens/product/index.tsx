import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import type { OffProduct } from '@/domain/off-product';
import { t } from '@/i18n';

import { Field, ProductComposition } from './details';

export type RefreshResult =
  { status: 'updated'; product: OffProduct } | { status: 'not_found' | 'failed' | 'disabled' };

interface Props {
  barcode: string;
  userName: string | null;
  product: OffProduct | null;
  /** "Actualizar datos": one lookup, subject to the notice and the setting (FR-029). */
  onRefresh: () => Promise<RefreshResult>;
  onBack: () => void;
}

const REFRESH_ERROR = {
  not_found: 'product.refreshNotFound',
  failed: 'product.refreshFailed',
  disabled: 'product.refreshDisabled',
} as const;

/** Read-only sheet of a scanned product (spec 2, FR-027, FR-028). */
export function ProductScreen(props: Props) {
  const [product, setProduct] = useState(props.product);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function refresh() {
    setRefreshing(true);
    setMessage(null);
    let result: RefreshResult;
    try {
      result = await props.onRefresh();
    } catch {
      result = { status: 'failed' };
    }
    setRefreshing(false);
    if (result.status === 'updated') {
      setProduct(result.product);
      setMessage({ text: t('product.updated'), error: false });
    } else {
      setMessage({ text: t(REFRESH_ERROR[result.status]), error: true });
    }
  }

  // The Spanish name first; the other one only when it adds something.
  const name = product?.productNameEs ?? product?.productName ?? null;
  const otherName =
    product?.productNameEs && product.productName && product.productName !== product.productNameEs
      ? product.productName
      : null;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('product.title')}
      </Text>
      <Field label="product.code" value={props.barcode} />
      {props.userName !== null && <Field label="product.myName" value={props.userName} />}

      {product === null ? (
        <Text style={styles.body}>{t('product.noData')}</Text>
      ) : (
        <>
          <Field label="product.name" value={name} />
          {otherName !== null && <Field label="product.nameOther" value={otherName} />}
          <Field label="product.brands" value={product.brands} />
          <Field label="product.quantity" value={product.quantity} />
          <ProductComposition product={product} />
        </>
      )}

      {refreshing && <Text style={styles.hint}>{t('mealForm.searching')}</Text>}
      {message !== null && (
        <Text
          accessibilityRole={message.error ? 'alert' : undefined}
          accessibilityLiveRegion="polite"
          style={message.error ? styles.error : styles.hint}
        >
          {message.text}
        </Text>
      )}

      <View style={styles.actions}>
        <SecondaryButton label={t('product.back')} onPress={props.onBack} />
        <PrimaryButton
          label={t('product.refresh')}
          onPress={() => void refresh()}
          disabled={refreshing}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 24 },
  hint: { fontSize: 15, color: '#555' },
  error: { color: '#B3261E', fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
});
