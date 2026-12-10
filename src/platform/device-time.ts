// Reads the device clock and time zone. Domain code receives these values as arguments.
import { getCalendars } from 'expo-localization';

import type { RecordedTime } from '@/domain/time';

export function deviceTimeZone(): string {
  return getCalendars()[0]?.timeZone ?? 'UTC';
}

/** The given instant (default: now) with the device zone and its offset at that instant. */
export function deviceRecordedTime(utc: number = Date.now()): RecordedTime {
  return { utc, tz: deviceTimeZone(), offsetMin: -new Date(utc).getTimezoneOffset() };
}
