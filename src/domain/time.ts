import { DomainError } from './errors';

/** Milliseconds since 1970-01-01 UTC. */
export type Instant = number;

/** Local calendar day, `YYYY-MM-DD`. */
export type LocalDate = string;

/** A moment as the user lived it: exact instant plus the device zone and offset at that time. */
export interface RecordedTime {
  utc: Instant;
  /** IANA zone name, or 'UTC' when unknown. */
  tz: string;
  /** Minutes ahead of UTC at that instant (e.g. 60 in Madrid in winter). */
  offsetMin: number;
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** Shifts the instant by the stored offset so UTC getters read local wall-clock values. */
function wallClock(time: Pick<RecordedTime, 'utc' | 'offsetMin'>): Date {
  return new Date(time.utc + time.offsetMin * MINUTE_MS);
}

export function localDateOf(time: Pick<RecordedTime, 'utc' | 'offsetMin'>): LocalDate {
  return wallClock(time).toISOString().slice(0, 10);
}

export function localTimeOf(time: Pick<RecordedTime, 'utc' | 'offsetMin'>): {
  hour: number;
  minute: number;
} {
  const clock = wallClock(time);
  return { hour: clock.getUTCHours(), minute: clock.getUTCMinutes() };
}

function parseLocalDate(date: LocalDate): number {
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(ms) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new RangeError('Invalid local date');
  }
  return ms;
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return new Date(parseLocalDate(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Negative if `a` is before `b`, 0 if equal, positive if after. */
export function compareLocalDates(a: LocalDate, b: LocalDate): number {
  return parseLocalDate(a) - parseLocalDate(b);
}

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(date: LocalDate): number {
  return new Date(parseLocalDate(date)).getUTCDay();
}

export function assertNotFuture(utc: Instant, now: Instant): void {
  if (utc > now) throw new DomainError('time.inFuture');
}
