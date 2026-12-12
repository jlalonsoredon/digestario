import { es } from './es';

// Constitution principle III: no diagnoses, causes or diet advice (FR-036).
const FORBIDDEN: { pattern: RegExp; allowedIn?: (key: string) => boolean }[] = [
  { pattern: /\bcausa/i },
  { pattern: /\bprovoca/i },
  { pattern: /intoleran/i },
  { pattern: /al[eé]rgic/i },
  { pattern: /debes dejar de comer/i },
  { pattern: /\bevita(r)?\b/i },
  // Only the initial notice may mention diagnosis, to say the app does not diagnose.
  { pattern: /diagn[oó]stic/i, allowedIn: (key) => key.startsWith('notice.') },
];

describe('UI texts (FR-036)', () => {
  it.each(FORBIDDEN.map((rule) => [String(rule.pattern), rule] as const))(
    'never use %s',
    (_name, rule) => {
      const offending = Object.entries(es)
        .filter(([key]) => !(rule.allowedIn?.(key) ?? false))
        .filter(([, text]) => rule.pattern.test(text))
        .map(([key]) => key);
      expect(offending).toEqual([]);
    },
  );

  it('the notice says the app does not diagnose', () => {
    expect(es['notice.noDiagnosis']).toMatch(/no diagnostica/);
  });
});
