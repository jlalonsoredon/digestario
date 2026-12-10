import { DOMAIN_ERROR_CODES } from '@/domain/errors';

import { errorText, formatDuration, formatLocalDate, t } from './index';

describe('formatDuration', () => {
  const MIN = 60_000;
  it('writes hours and minutes, leaving out zero parts', () => {
    expect(formatDuration(150 * MIN)).toBe('2 h 30 min');
    expect(formatDuration(45 * MIN)).toBe('45 min');
    expect(formatDuration(3 * 60 * MIN)).toBe('3 h');
    expect(formatDuration(72 * 60 * MIN)).toBe('72 h');
  });
});

describe('errorText', () => {
  it.each(DOMAIN_ERROR_CODES)('has a Spanish text for %s', (code) => {
    expect(errorText(code)).toBe(t(`error.${code}`));
    expect(errorText(code)).not.toContain(code);
  });
});

describe('t', () => {
  it('returns the Spanish text for a key', () => {
    expect(t('diary.today')).toBe('Hoy');
  });

  it('replaces named parameters', () => {
    expect(t('validation.tooLong', { max: 100 })).toBe('Máximo 100 caracteres');
  });

  it('only accepts known keys', () => {
    // @ts-expect-error unknown keys must not compile
    expect(() => t('does.not.exist')).toThrow();
  });
});

describe('formatLocalDate', () => {
  const today = '2026-12-10';

  it('says "Hoy" and "Ayer" for today and yesterday', () => {
    expect(formatLocalDate('2026-12-10', today)).toBe('Hoy');
    expect(formatLocalDate('2026-12-09', today)).toBe('Ayer');
  });

  it('writes other days in full Spanish form', () => {
    expect(formatLocalDate('2026-12-08', today)).toBe('martes, 8 de diciembre de 2026');
    expect(formatLocalDate('2026-01-01', today)).toBe('jueves, 1 de enero de 2026');
  });
});
