import { Pressable, StyleSheet, Text, View } from 'react-native';

export interface Choice<T extends string | number> {
  value: T;
  label: string;
}

interface Props<T extends string | number> {
  label: string;
  options: readonly Choice<T>[];
  value: T | null;
  onChange: (value: T | null) => void;
  /** Pressing the chosen option again clears it. */
  allowDeselect?: boolean;
  testID?: string;
}

/** Single choice shown as chips, announced as a radio group. */
export function ChoiceChips<T extends string | number>(props: Props<T>) {
  return (
    <View
      testID={props.testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={props.label}
      style={styles.group}
    >
      {props.options.map((option) => {
        const selected = props.value === option.value;
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected }}
            onPress={() => props.onChange(selected && props.allowDeselect ? null : option.value)}
            style={[styles.chip, selected && styles.selected]}
          >
            <Text style={selected ? styles.selectedText : styles.text}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },
  selected: { backgroundColor: '#1F5F8B', borderColor: '#1F5F8B' },
  text: { fontSize: 16 },
  selectedText: { fontSize: 16, color: '#FFFFFF' },
});
