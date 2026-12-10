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
}

const SUGGESTION_LIMIT = 5;

/** One food of a meal: name with suggestions from the history, and an optional portion. */
export function FoodItemInput(props: Props) {
  const number = props.index + 1;
  const [suggestions, setSuggestions] = useState<string[]>([]);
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

  function pick(name: string) {
    lastSearch.current += 1; // drop answers still on their way
    setSuggestions([]);
    props.onChangeName(name);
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

      {suggestions.length > 0 && (
        <View accessibilityLabel={t('mealForm.suggestions')} style={styles.suggestions}>
          {suggestions.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityLabel={name}
              onPress={() => pick(name)}
              style={styles.suggestion}
            >
              <Text>{name}</Text>
            </Pressable>
          ))}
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
  remove: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  removeText: { fontSize: 24 },
  suggestions: { gap: 4 },
  suggestion: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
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
