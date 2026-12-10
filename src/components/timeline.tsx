import { Pressable, StyleSheet, Text, View } from 'react-native';

import { localTimeOf, type RecordedTime } from '@/domain/time';
import { formatHourMinute } from '@/i18n';

/** One row of the day: a meal or a symptom, shown at its local time. */
export interface TimelineEntry {
  id: string;
  kind: 'meal' | 'symptom';
  time: Pick<RecordedTime, 'utc' | 'offsetMin'>;
  title: string;
}

export function sortTimeline(entries: readonly TimelineEntry[]): TimelineEntry[] {
  return [...entries].sort((a, b) => a.time.utc - b.time.utc || a.id.localeCompare(b.id));
}

interface TimelineProps {
  entries: readonly TimelineEntry[];
  /** When given, each row is a button that opens the entry. */
  onOpen?: (entry: TimelineEntry) => void;
}

export function Timeline({ entries, onOpen }: TimelineProps) {
  return (
    <View style={styles.list}>
      {sortTimeline(entries).map((entry) => {
        const time = formatHourMinute(localTimeOf(entry.time));
        const content = (
          <>
            <Text testID="timeline-entry-time" style={styles.time}>
              {time}
            </Text>
            <Text testID="timeline-entry-title" style={styles.title}>
              {entry.title}
            </Text>
          </>
        );
        const key = `${entry.kind}:${entry.id}`;
        return onOpen ? (
          <Pressable
            key={key}
            testID="timeline-entry"
            accessibilityRole="button"
            accessibilityLabel={`${time} ${entry.title}`}
            onPress={() => onOpen(entry)}
            style={styles.row}
          >
            {content}
          </Pressable>
        ) : (
          <View key={key} testID="timeline-entry" style={styles.row}>
            {content}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 8, minHeight: 48 },
  time: { fontVariant: ['tabular-nums'], fontSize: 16, minWidth: 52 },
  title: { flex: 1, fontSize: 16 },
});
