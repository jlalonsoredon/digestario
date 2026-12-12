import type { DomainErrorCode } from '@/domain/errors';
import { dayOfWeek, type LocalDate, addDays } from '@/domain/time';

import { es, type TextKey } from './es';

export type { TextKey } from './es';

const texts: Readonly<Record<TextKey, string>> = es;

export function t(key: TextKey, params: Readonly<Record<string, string | number>> = {}): string {
  const text = texts[key];
  if (text === undefined) throw new Error(`Missing text: ${String(key)}`);
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in params ? String(params[name]) : placeholder,
  );
}

/** "Hoy", "Ayer" or "martes, 8 de diciembre de 2026". Does not depend on Intl (Hermes). */
export function formatLocalDate(date: LocalDate, today: LocalDate): string {
  if (date === today) return t('diary.today');
  if (date === addDays(today, -1)) return t('diary.yesterday');
  const [year, month, day] = date.split('-').map(Number);
  return t('date.long', {
    weekday: t(`date.weekday.${dayOfWeek(date)}` as TextKey),
    day: day ?? '',
    month: t(`date.month.${month}` as TextKey),
    year: year ?? '',
  });
}

/**
 * Readable name of an Open Food Facts tag such as "en:milk": the Spanish name of the 14 EU
 * allergens, otherwise the tag without its language prefix.
 */
export function tagLabel(tag: string): string {
  const name = tag.replace(/^[a-z]{2}:/, '');
  const key = `allergen.${name}`;
  return key in texts ? t(key as TextKey) : name.replace(/-/g, ' ');
}

/** Spanish message for a domain validation error. */
export function errorText(code: DomainErrorCode): string {
  return t(`error.${code}`);
}

/** "2 h 30 min", "45 min" or "3 h". */
export function formatDuration(ms: number): string {
  const total = Math.round(ms / 60_000);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return t('duration.minutes', { minutes });
  if (minutes === 0) return t('duration.hours', { hours });
  return t('duration.hoursMinutes', { hours, minutes });
}

/** "08:05". */
export function formatHourMinute(time: { hour: number; minute: number }): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return t('time.hourMinute', { hour: pad(time.hour), minute: pad(time.minute) });
}
