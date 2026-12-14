import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { DatePickerButton } from '@/components/date-picker-button';
import { DayStatusBar } from '@/components/day-status';
import { Timeline, type TimelineEntry } from '@/components/timeline';
import type { DayStatus } from '@/domain/day';
import { addDays, compareLocalDates, type LocalDate } from '@/domain/time';
import { formatLocalDate, t } from '@/i18n';

interface Props {
  today: LocalDate;
  loadDay: (date: LocalDate) => Promise<TimelineEntry[]>;
  onAddMeal?: () => void;
  onAddSymptom?: () => void;
  onOpenEntry?: (entry: TimelineEntry) => void;
  onOpenSettings?: () => void;
  /** Spec 3, FR-001: the recipes, next to the settings. */
  onOpenRecipes?: () => void;
  loadStatus?: (date: LocalDate) => Promise<DayStatus>;
  onMarkSymptomFree?: (date: LocalDate) => Promise<void>;
  onUnmarkSymptomFree?: (date: LocalDate) => Promise<void>;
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
  onOpenRecipes,
  loadStatus,
  onMarkSymptomFree,
  onUnmarkSymptomFree,
  revision = 0,
}: Props) {
  const [date, setDate] = useState<LocalDate>(today);
  const [result, setResult] = useState<DayResult | null>(null);
  const day = result?.date === date ? result : { status: 'loading' as const };
  const isToday = compareLocalDates(date, today) >= 0;
  // Status of the shown day, keyed by date like the entries; `changes` reloads it after a mark.
  const [statusResult, setStatusResult] = useState<{ date: LocalDate; status: DayStatus } | null>(
    null,
  );
  const [changes, setChanges] = useState(0);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const dayStatus = statusResult?.date === date ? statusResult.status : null;

  useEffect(() => {
    if (!loadStatus) return;
    void revision;
    void changes;
    let current = true;
    loadStatus(date).then(
      (status) => current && setStatusResult({ date, status }),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [date, loadStatus, revision, changes]);

  async function changeMark(change: ((date: LocalDate) => Promise<void>) | undefined) {
    if (!change) return;
    setStatusBusy(true);
    setStatusError(false);
    try {
      await change(date);
      setChanges((n) => n + 1);
    } catch {
      setStatusError(true);
    } finally {
      setStatusBusy(false);
    }
  }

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
      <View style={styles.goTo}>
        <DatePickerButton
          testID="diary-go-to-date"
          label={t('diary.goToDate')}
          value={date}
          maximum={today}
          onChange={(picked) => {
            // The native calendar already limits the choice; this keeps the rule here too.
            if (compareLocalDates(picked, today) <= 0) setDate(picked);
          }}
        />
      </View>
      {dayStatus !== null && (
        <DayStatusBar
          status={dayStatus}
          busy={statusBusy}
          onMark={() => void changeMark(onMarkSymptomFree)}
          onUnmark={() => void changeMark(onUnmarkSymptomFree)}
        />
      )}
      {statusError && (
        <Text accessibilityRole="alert" style={styles.statusError}>
          {t('day.markError')}
        </Text>
      )}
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
      {(onOpenSettings || onOpenRecipes) && (
        <View style={styles.footer}>
          {onOpenRecipes && <SecondaryButton label={t('diary.recipes')} onPress={onOpenRecipes} />}
          {onOpenSettings && (
            <SecondaryButton label={t('diary.settings')} onPress={onOpenSettings} />
          )}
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
  statusError: { color: '#B3261E', fontSize: 15, marginHorizontal: 16, marginTop: 4 },
  goTo: { alignItems: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingBottom: 8 },
  actions: { flexDirection: 'row', justifyContent: 'center', padding: 16, gap: 12 },
});
