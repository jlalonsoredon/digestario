import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FOOD_NAME_MAX, PORTIONS, type Portion } from '@/domain/meal';
import { t } from '@/i18n';

import { LengthCounter } from './length-counter';

interface Props {
  index: number;
  name: string;
  portion: Portion | null;
  onChangeName: (name: string) => void;
  onChangePortion: (portion: Portion | null) => void;
  onRemove?: () => void;
  searchSuggestions: (text: string) => Promise<string[]>;
  /** Long-pressing a suggestion offers to stop suggesting it (FR-010). */
  hideSuggestion?: (name: string) => Promise<void>;
  /** Opens the scanner for this food (spec 2, FR-001); absent when scanning is not offered. */
  onScan?: () => void;
  /** True while the name of a scanned code is being looked for. */
  resolving?: boolean;
  /** Why the name of a scanned code has to be typed (spec 2, FR-021). */
  scanNotice?: string | null;
  /** Present when the lookup failed: asks again, once per press. */
  onRetry?: () => void;
  /** Present for a food linked to a code: opens its product sheet (FR-027). */
  onShowProduct?: () => void;
  /** A suggestion was picked (it carries no code, FR-015). */
  onPickSuggestion?: (name: string) => void;
}

const SUGGESTION_LIMIT = 5;

/** One food of a meal: name with suggestions from the history, and an optional portion. */
export function FoodItemInput(props: Props) {
  const number = props.index + 1;
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const lastSearch = useRef(0);
  const [offeringHide, setOfferingHide] = useState<string | null>(null);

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

  function pick(name: string) {
    lastSearch.current += 1; // drop answers still on their way
    setSuggestions([]);
    setOfferingHide(null);
    if (props.onPickSuggestion) props.onPickSuggestion(name);
    else props.onChangeName(name);
  }

  async function hide(name: string) {
    setOfferingHide(null);
    try {
      await props.hideSuggestion?.(name);
      setSuggestions((current) => current.filter((suggestion) => suggestion !== name));
    } catch {
      // Nothing changes: the suggestion stays and can be hidden again.
    }
  }

  return (
    <View testID={`food-row-${props.index}`} style={styles.row}>
      <View style={styles.nameLine}>
        <TextInput
          accessibilityLabel={t('mealForm.foodName', { number })}
          placeholder={t('mealForm.foodPlaceholder')}
          value={props.name}
          onChangeText={changeName}
          maxLength={FOOD_NAME_MAX}
          autoCapitalize="sentences"
          style={styles.input}
        />
        {props.onScan && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mealForm.scan', { number })}
            onPress={props.onScan}
            style={styles.scan}
          >
            <Text style={styles.scanText}>{t('mealForm.scanShort')}</Text>
          </Pressable>
        )}
        {props.onRemove && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mealForm.removeFood', { number })}
            onPress={props.onRemove}
            style={styles.remove}
          >
            <Text style={styles.removeText}>×</Text>
          </Pressable>
        )}
      </View>
      <LengthCounter length={props.name.length} max={FOOD_NAME_MAX} />
      {props.onShowProduct && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('mealForm.showProduct', { number })}
          onPress={props.onShowProduct}
          style={styles.link}
        >
          <Text style={styles.scanText}>{t('mealForm.showProductShort')}</Text>
        </Pressable>
      )}
      {props.onScan && props.resolving && (
        <Text accessibilityLiveRegion="polite" style={styles.searching}>
          {t('mealForm.searching')}
        </Text>
      )}
      {props.onScan && !props.resolving && props.scanNotice ? (
        <View style={styles.notice}>
          <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
            {props.scanNotice}
          </Text>
          {props.onRetry && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('mealForm.retry', { number })}
              onPress={props.onRetry}
              style={styles.scan}
            >
              <Text style={styles.scanText}>{t('mealForm.retryShort')}</Text>
            </Pressable>
          )}
        </View>
      ) : null}

      {suggestions.length > 0 && (
        <View accessibilityLabel={t('mealForm.suggestions')} style={styles.suggestions}>
          {suggestions.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityLabel={name}
              onPress={() => pick(name)}
              onLongPress={props.hideSuggestion ? () => setOfferingHide(name) : undefined}
              style={styles.suggestion}
            >
              <Text>{name}</Text>
            </Pressable>
          ))}
          {offeringHide !== null && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('mealForm.hideSuggestion', { name: offeringHide })}
              onPress={() => void hide(offeringHide)}
              style={styles.hide}
            >
              <Text style={styles.hideText}>
                {t('mealForm.hideSuggestion', { name: offeringHide })}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('mealForm.portion')}
        style={styles.portions}
      >
        {PORTIONS.map((portion) => {
          const selected = props.portion === portion;
          return (
            <Pressable
              key={portion}
              accessibilityRole="radio"
              accessibilityLabel={t(`portion.${portion}`)}
              accessibilityState={{ checked: selected }}
              onPress={() => props.onChangePortion(selected ? null : portion)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={selected ? styles.chipTextSelected : undefined}>
                {t(`portion.${portion}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingVertical: 8 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    flex: 1,
    minHeight: 48,
    fontSize: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  scan: { minHeight: 48, paddingHorizontal: 8, justifyContent: 'center' },
  scanText: { color: '#1F5F8B', fontSize: 16, fontWeight: '600' },
  searching: { fontSize: 14, color: '#555' },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  noticeText: { flex: 1, fontSize: 14, color: '#7A4B00' },
  remove: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  removeText: { fontSize: 24 },
  suggestions: { gap: 4 },
  suggestion: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  hide: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  hideText: { color: '#B3261E', fontWeight: '600' },
  portions: { flexDirection: 'row', gap: 8 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipSelected: { backgroundColor: '#1F5F8B', borderColor: '#1F5F8B' },
  chipTextSelected: { color: '#FFFFFF' },
});
