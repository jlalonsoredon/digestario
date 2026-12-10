import { StyleSheet, Text } from 'react-native';

import { t } from '@/i18n';

/** Shown from 80 % of the limit, so the user notices before reaching it. */
export function LengthCounter({ length, max }: { length: number; max: number }) {
  if (length < max * 0.8) return null;
  return (
    <Text style={[styles.counter, length >= max && styles.full]}>
      {t('validation.counter', { count: length, max })}
    </Text>
  );
}

const styles = StyleSheet.create({
  counter: { alignSelf: 'flex-end', fontSize: 12 },
  full: { fontWeight: '700' },
});
