import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Instant } from '@/domain/time';

interface Props {
  label: string;
  dateLabel: string;
  timeLabel: string;
  /** Already formatted by the screen, e.g. "Hoy" and "08:15". */
  dateText: string;
  timeText: string;
  value: Instant;
  maximum: Instant;
  onChange: (utc: Instant) => void;
  testID?: string;
}

/**
 * Date and time chosen with the native Android dialogs. The picked wall-clock values are
 * read in the device time zone; the screen turns the result into a RecordedTime.
 */
export function DateTimeField(props: Props) {
  const [mode, setMode] = useState<'date' | 'time' | null>(null);

  function apply(picked: Date) {
    const current = new Date(props.value);
    const next =
      mode === 'date'
        ? new Date(
            picked.getFullYear(),
            picked.getMonth(),
            picked.getDate(),
            current.getHours(),
            current.getMinutes(),
          )
        : new Date(
            current.getFullYear(),
            current.getMonth(),
            current.getDate(),
            picked.getHours(),
            picked.getMinutes(),
          );
    props.onChange(next.getTime());
  }

  return (
    <View style={styles.field} testID={props.testID}>
      <Text style={styles.label}>{props.label}</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${props.dateLabel}: ${props.dateText}`}
          onPress={() => setMode('date')}
          style={styles.button}
        >
          <Text style={styles.value}>{props.dateText}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${props.timeLabel}: ${props.timeText}`}
          onPress={() => setMode('time')}
          style={styles.button}
        >
          <Text style={styles.value}>{props.timeText}</Text>
        </Pressable>
      </View>
      {mode !== null && (
        <DateTimePicker
          value={new Date(props.value)}
          mode={mode}
          maximumDate={new Date(props.maximum)}
          is24Hour
          presentation="dialog"
          onChange={(event, date) => {
            if (event.type === 'set' && date) apply(date);
            setMode(null);
          }}
          onDismiss={() => setMode(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4 },
  label: { fontSize: 14, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 12 },
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  value: { fontSize: 16 },
});
