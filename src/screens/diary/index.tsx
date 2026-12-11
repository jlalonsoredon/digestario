import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { Timeline, type TimelineEntry } from '@/components/timeline';
import { addDays, compareLocalDates, type LocalDate } from '@/domain/time';
import { formatLocalDate, t } from '@/i18n';

interface Props {
  today: LocalDate;
  loadDay: (date: LocalDate) => Promise<TimelineEntry[]>;
  onAddMeal?: () => void;
  onAddSymptom?: () => void;
  onOpenEntry?: (entry: TimelineEntry) => void;
  onOpenSettings?: () => void;
  /** Bumped when data may have changed in the background (e.g. symptoms closed automatically). */
  revision?: number;
}

/** Result of loading one day; while it belongs to another day, the current one is loading. */
type DayResult =
  | { date: LocalDate; status: 'loaded'; entries: TimelineEntry[] }
  | { date: LocalDate; status: 'failed' };

export function DiaryScreen({
  today,
  loadDay,
  onAddMeal,
  onAddSymptom,
  onOpenEntry,
  onOpenSettings,
  revision = 0,
}: Props) {
  const [date, setDate] = useState<LocalDate>(today);
  const [result, setResult] = useState<DayResult | null>(null);
  const day = result?.date === date ? result : { status: 'loading' as const };
  const isToday = compareLocalDates(date, today) >= 0;

  useEffect(() => {
    void revision;
    let current = true; // ignore answers for a day the user already left
    loadDay(date).then(
      (entries) => current && setResult({ date, status: 'loaded', entries }),
      () => current && setResult({ date, status: 'failed' }),
    );
    return () => {
      current = false;
    };
  }, [date, loadDay, revision]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('diary.previousDay')}
          onPress={() => setDate((d) => addDays(d, -1))}
          style={styles.navButton}
        >
          <Text style={styles.navText}>‹</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>
          {formatLocalDate(date, today)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('diary.nextDay')}
          accessibilityState={{ disabled: isToday }}
          disabled={isToday}
          onPress={() => setDate((d) => addDays(d, 1))}
          style={[styles.navButton, isToday && styles.navDisabled]}
        >
          <Text style={styles.navText}>›</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {day.status === 'failed' && <Text style={styles.message}>{t('diary.loadError')}</Text>}
        {day.status === 'loaded' && day.entries.length === 0 && (
          <Text style={styles.message}>{t('diary.empty')}</Text>
        )}
        {day.status === 'loaded' && day.entries.length > 0 && (
          <Timeline entries={day.entries} onOpen={onOpenEntry} />
        )}
      </ScrollView>
      <View style={styles.actions}>
        {onAddMeal && <PrimaryButton label={t('diary.addMeal')} onPress={onAddMeal} />}
        {onAddSymptom && <PrimaryButton label={t('diary.addSymptom')} onPress={onAddSymptom} />}
      </View>
      {onOpenSettings && (
        <View style={styles.footer}>
          <SecondaryButton label={t('diary.settings')} onPress={onOpenSettings} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  title: { flex: 1, fontSize: 20, fontWeight: '600', textAlign: 'center' },
  navButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  navDisabled: { opacity: 0.3 },
  navText: { fontSize: 28 },
  content: { padding: 16 },
  message: { fontSize: 16, textAlign: 'center', marginTop: 32 },
  footer: { alignItems: 'center', paddingBottom: 8 },
  actions: { flexDirection: 'row', justifyContent: 'center', padding: 16, gap: 12 },
});
