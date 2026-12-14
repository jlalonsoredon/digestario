import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import type { OffProduct } from '@/domain/off-product';
import { t } from '@/i18n';
import type { ScanOutcome } from '@/services/scan-lookup';
import type { ScanTarget } from '@/services/scan-result';

import { ProductComposition } from '../product/details';

interface Props {
  code: string;
  /** null while the lookup is under way. */
  outcome: ScanOutcome | null;
  /** "Añadir a la toma" with the panel's name, or "Añadir sin nombre" with null (FR-039). */
  onAdd: (name: string | null) => void;
  /** "Volver a escanear", also when the panel is slid down (FR-038). */
  onRescan: () => void;
  onRetry: () => void;
  onTypeCode: () => void;
  insets?: { top: number; bottom: number };
  /** Where the product goes; "meal" when absent (spec 3, FR-022). */
  target?: ScanTarget;
}

const ADD_LABEL = {
  meal: 'panel.add',
  recipe: 'panel.addToRecipe',
  dish: 'panel.addToDish',
} as const;

const FAILED = {
  network: 'panel.failedNetwork',
  timeout: 'panel.failedTimeout',
  server: 'panel.failedServer',
} as const;

/**
 * Result of a read, in a sheet that rises from the bottom over the camera and slides up to the
 * full product sheet (spec 2, FR-036, FR-037; research R9). No picture and no score.
 */
export function ResultPanel(props: Props) {
  const { code, outcome, onAdd, onRescan, onRetry, onTypeCode, insets } = props;
  const addLabel = t(ADD_LABEL[props.target ?? 'meal']);
  const product =
    outcome !== null && (outcome.kind === 'found' || outcome.kind === 'mine')
      ? outcome.product
      : null;
  return (
    <BottomSheet
      header={header()}
      onDismiss={onRescan}
      topInset={insets?.top}
      bottomInset={insets?.bottom}
    >
      {product !== null ? <ProductComposition product={product} /> : null}
    </BottomSheet>
  );

  function header(): ReactNode {
    if (outcome === null) {
      return (
        <>
          <Code code={code} />
          <Text accessibilityLiveRegion="polite" style={styles.message}>
            {t('panel.searching')}
          </Text>
        </>
      );
    }
    switch (outcome.kind) {
      case 'found':
      case 'mine':
        return (
          <Product
            code={code}
            title={outcome.name}
            product={outcome.product}
            addLabel={addLabel}
            onAdd={() => onAdd(outcome.name)}
            onRescan={onRescan}
          />
        );
      case 'not_found':
        return (
          <>
            <Text accessibilityRole="header" style={styles.title}>
              {t('panel.notFound')}
            </Text>
            <Text style={styles.bigCode}>{code}</Text>
            <Text style={styles.message}>{t('panel.checkCode')}</Text>
            <View style={styles.actions}>
              <PrimaryButton label={t('panel.rescan')} onPress={onRescan} />
              <SecondaryButton label={t('panel.addWithoutName')} onPress={() => onAdd(null)} />
              <SecondaryButton label={t('scanner.typeCode')} onPress={onTypeCode} />
            </View>
          </>
        );
      case 'failed':
        return (
          <>
            <Text accessibilityRole="alert" style={styles.title}>
              {t(FAILED[outcome.reason])}
            </Text>
            <Code code={code} />
            <View style={styles.actions}>
              <PrimaryButton label={t('panel.retry')} onPress={onRetry} />
              <SecondaryButton label={t('panel.addWithoutName')} onPress={() => onAdd(null)} />
              <SecondaryButton label={t('panel.rescan')} onPress={onRescan} />
            </View>
          </>
        );
      case 'disabled':
        return (
          <>
            <Text style={styles.title}>{t('panel.disabled')}</Text>
            <Code code={code} />
            <View style={styles.actions}>
              <PrimaryButton label={t('panel.addWithoutName')} onPress={() => onAdd(null)} />
              <SecondaryButton label={t('panel.rescan')} onPress={onRescan} />
            </View>
          </>
        );
    }
  }
}

function Code({ code }: { code: string }) {
  return <Text style={styles.code}>{code}</Text>;
}

function Product(props: {
  code: string;
  title: string | null;
  product: OffProduct | null;
  addLabel: string;
  onAdd: () => void;
  onRescan: () => void;
}) {
  const { product } = props;
  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>
        {props.title ?? t('panel.noName')}
      </Text>
      {product?.brands != null && <Text style={styles.detail}>{product.brands}</Text>}
      {product?.quantity != null && <Text style={styles.detail}>{product.quantity}</Text>}
      <Code code={props.code} />
      <View style={styles.actions}>
        <PrimaryButton label={props.addLabel} onPress={props.onAdd} />
        <SecondaryButton label={t('panel.rescan')} onPress={props.onRescan} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '600' },
  detail: { fontSize: 17, color: '#333' },
  code: { fontSize: 15, color: '#555', fontVariant: ['tabular-nums'] },
  bigCode: { fontSize: 30, fontWeight: '600', letterSpacing: 2, fontVariant: ['tabular-nums'] },
  message: { fontSize: 17, lineHeight: 24 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
});
