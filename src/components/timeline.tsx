import { StyleSheet, Text, View } from 'react-native';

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

export function Timeline({ entries }: { entries: readonly TimelineEntry[] }) {
  return (
    <View style={styles.list}>
      {sortTimeline(entries).map((entry) => (
        <View key={`${entry.kind}:${entry.id}`} testID="timeline-entry" style={styles.row}>
          <Text testID="timeline-entry-time" style={styles.time}>
            {formatHourMinute(localTimeOf(entry.time))}
          </Text>
          <Text testID="timeline-entry-title" style={styles.title}>
            {entry.title}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 8 },
  time: { fontVariant: ['tabular-nums'], fontSize: 16, minWidth: 52 },
  title: { flex: 1, fontSize: 16 },
});
