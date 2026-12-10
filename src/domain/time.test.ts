import { DomainError } from './errors';
import {
  addDays,
  assertNotFuture,
  compareLocalDates,
  dayOfWeek,
  localDateOf,
  localTimeOf,
  type RecordedTime,
} from './time';

const at = (iso: string, offsetMin: number, tz = 'Europe/Madrid'): RecordedTime => ({
  utc: Date.parse(iso),
  tz,
  offsetMin,
});

describe('localDateOf', () => {
  it('uses the stored offset, not the machine time zone', () => {
    expect(localDateOf(at('2026-12-10T10:00:00Z', 60))).toBe('2026-12-10');
  });

  it('moves to the next local day after local midnight', () => {
    // 23:30 UTC + 60 min = 00:30 local on the next day.
    expect(localDateOf(at('2026-12-09T23:30:00Z', 60))).toBe('2026-12-10');
  });

  it('stays on the previous local day for negative offsets', () => {
    // 02:00 UTC − 5 h = 21:00 local on the previous day.
    expect(localDateOf(at('2026-12-10T02:00:00Z', -300, 'America/New_York'))).toBe('2026-12-09');
  });

  it('treats 00:00 local as the start of the day', () => {
    expect(localDateOf(at('2026-12-09T23:00:00Z', 60))).toBe('2026-12-10');
    expect(localDateOf(at('2026-12-09T22:59:59Z', 60))).toBe('2026-12-09');
  });
});

describe('localTimeOf', () => {
  it('returns hour and minute in local time', () => {
    expect(localTimeOf(at('2026-12-10T07:45:00Z', 60))).toEqual({ hour: 8, minute: 45 });
  });

  it('follows the offset saved on each side of a daylight saving change', () => {
    // Spring forward in Madrid on 2026-03-29: before 01:00 UTC the offset is 60, after it 120.
    expect(localTimeOf(at('2026-03-29T00:30:00Z', 60))).toEqual({ hour: 1, minute: 30 });
    expect(localTimeOf(at('2026-03-29T01:30:00Z', 120))).toEqual({ hour: 3, minute: 30 });
    // Fall back on 2026-10-25: the same local hour happens twice.
    expect(localTimeOf(at('2026-10-25T00:30:00Z', 120))).toEqual({ hour: 2, minute: 30 });
    expect(localTimeOf(at('2026-10-25T01:30:00Z', 60))).toEqual({ hour: 2, minute: 30 });
  });
});

describe('local date helpers', () => {
  it('adds and subtracts days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('compares local dates', () => {
    expect(compareLocalDates('2026-12-09', '2026-12-10')).toBeLessThan(0);
    expect(compareLocalDates('2026-12-10', '2026-12-10')).toBe(0);
    expect(compareLocalDates('2027-01-01', '2026-12-31')).toBeGreaterThan(0);
  });

  it('returns the day of the week (0 = Sunday)', () => {
    expect(dayOfWeek('2026-12-10')).toBe(4); // Thursday
    expect(dayOfWeek('2026-12-13')).toBe(0); // Sunday
  });
});

describe('assertNotFuture', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');

  it('accepts past and present instants', () => {
    expect(() => assertNotFuture(now - 1, now)).not.toThrow();
    expect(() => assertNotFuture(now, now)).not.toThrow();
  });

  it('rejects instants in the future with a stable code', () => {
    expect(() => assertNotFuture(now + 60_000, now)).toThrow(DomainError);
    try {
      assertNotFuture(now + 60_000, now);
    } catch (error) {
      expect((error as DomainError).code).toBe('time.inFuture');
    }
  });
});
