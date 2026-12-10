import { Picker } from '@expo/ui/community/picker';
import { StyleSheet, Text, View } from 'react-native';

export interface SelectOption<T extends string> {
  value: T | null;
  label: string;
}

interface Props<T extends string> {
  label: string;
  value: T | null;
  options: readonly SelectOption<T>[];
  onChange: (value: T | null) => void;
  testID?: string;
}

/** Native drop-down (Material 3 on Android, via @expo/ui). */
export function Select<T extends string>({ label, value, options, onChange, testID }: Props<T>) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Picker<T | null>
        testID={testID}
        selectedValue={value}
        onValueChange={(next) => onChange(next)}
      >
        {options.map((option) => (
          <Picker.Item key={option.value ?? ''} label={option.label} value={option.value} />
        ))}
      </Picker>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4 },
  label: { fontSize: 14, fontWeight: '600' },
});
