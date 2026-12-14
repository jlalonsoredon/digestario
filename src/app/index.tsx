import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { TimelineEntry } from '@/components/timeline';
import { localDateOf, type LocalDate } from '@/domain/time';
import { deviceRecordedTime } from '@/platform/device-time';
import { DiaryScreen } from '@/screens/diary';
import { mealToTimelineEntry, symptomToTimelineEntry } from '@/screens/diary/entries';
import { useDatabaseRevision } from '@/storage/database-context';
import { useRepositories } from '@/storage/repositories';

export default function DiaryRoute() {
  const { meals, symptoms, days } = useRepositories();
  const revision = useDatabaseRevision();
  // A new loader each time the diary regains focus, so it reloads after adding a record.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));
  // "Today" is recomputed on focus and on each return to the foreground (past midnight).
  const today = useMemo(() => {
    void visits;
    void revision;
    return localDateOf(deviceRecordedTime());
  }, [visits, revision]);

  const loadDay = useCallback(
    async (date: LocalDate): Promise<TimelineEntry[]> => {
      void visits;
      const [dayMeals, daySymptoms] = await Promise.all([
        meals.listByLocalDate(date),
        symptoms.listByLocalDate(date),
      ]);
      return [...dayMeals.map(mealToTimelineEntry), ...daySymptoms.map(symptomToTimelineEntry)];
    },
    [meals, symptoms, visits],
  );

  const loadStatus = useCallback(
    (date: LocalDate) => {
      void visits;
      return days.status(date);
    },
    [days, visits],
  );

  const openEntry = useCallback((entry: TimelineEntry) => {
    if (entry.kind === 'symptom') {
      router.push({ pathname: '/symptom/[id]', params: { id: entry.id } });
    } else {
      router.push({ pathname: '/meal/[id]', params: { id: entry.id } });
    }
  }, []);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <DiaryScreen
        today={today}
        loadDay={loadDay}
        revision={revision}
        onAddMeal={() => router.push('/meal/new')}
        onAddSymptom={() => router.push('/symptom/new')}
        onOpenEntry={openEntry}
        onOpenSettings={() => router.push('/settings')}
        onOpenRecipes={() => router.push('/recipes')}
        loadStatus={loadStatus}
        onMarkSymptomFree={(date) => days.markSymptomFree(date, today)}
        onUnmarkSymptomFree={(date) => days.unmarkSymptomFree(date)}
      />
    </SafeAreaView>
  );
}
