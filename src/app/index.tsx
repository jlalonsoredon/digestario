import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { TimelineEntry } from '@/components/timeline';
import { localDateOf } from '@/domain/time';
import { deviceRecordedTime } from '@/platform/device-time';
import { DiaryScreen } from '@/screens/diary';

// Meals and symptoms are wired in with their repositories (tasks T027 and T034).
const loadDay = async (): Promise<TimelineEntry[]> => [];

export default function DiaryRoute() {
  const [today] = useState(() => localDateOf(deviceRecordedTime()));
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <DiaryScreen today={today} loadDay={loadDay} />
    </SafeAreaView>
  );
}
