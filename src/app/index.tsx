import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { TimelineEntry } from '@/components/timeline';
import { localDateOf, type LocalDate } from '@/domain/time';
import { deviceRecordedTime } from '@/platform/device-time';
import { DiaryScreen } from '@/screens/diary';
import { mealToTimelineEntry } from '@/screens/diary/entries';
import { useRepositories } from '@/storage/repositories';

export default function DiaryRoute() {
  const { meals } = useRepositories();
  const [today] = useState(() => localDateOf(deviceRecordedTime()));
  // A new loader each time the diary regains focus, so it reloads after adding a meal.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));

  const loadDay = useCallback(
    async (date: LocalDate): Promise<TimelineEntry[]> => {
      void visits;
      return (await meals.listByLocalDate(date)).map(mealToTimelineEntry);
    },
    [meals, visits],
  );

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <DiaryScreen today={today} loadDay={loadDay} onAddMeal={() => router.push('/meal/new')} />
    </SafeAreaView>
  );
}
