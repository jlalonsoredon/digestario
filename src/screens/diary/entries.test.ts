import type { Meal } from '@/storage/repositories/meal-repository';
import type { Symptom } from '@/storage/repositories/symptom-repository';

import { mealToTimelineEntry, symptomToTimelineEntry } from './entries';

const base: Meal = {
  id: 'meal-1',
  eatenAt: { utc: Date.parse('2026-12-10T07:15:00Z'), tz: 'Europe/Madrid', offsetMin: 60 },
  localDate: '2026-12-10',
  mealType: 'breakfast',
  notes: null,
  items: [
    { id: 'i1', name: 'Café con leche', portion: 'normal' },
    { id: 'i2', name: 'Tostada con aceite', portion: 'large' },
  ],
};

describe('mealToTimelineEntry', () => {
  it('shows the meal type and every food with its portion', () => {
    expect(mealToTimelineEntry(base)).toEqual({
      id: 'meal-1',
      kind: 'meal',
      time: { utc: base.eatenAt.utc, offsetMin: 60 },
      title: 'Desayuno · Café con leche (normal), Tostada con aceite (grande)',
    });
  });

  it('omits what was left empty', () => {
    const entry = mealToTimelineEntry({
      ...base,
      mealType: null,
      items: [{ id: 'i1', name: 'Agua', portion: null }],
    });
    expect(entry.title).toBe('Agua');
  });
});

describe('symptomToTimelineEntry', () => {
  const start = Date.parse('2026-12-10T13:00:00Z');
  const symptom: Symptom = {
    id: 's-1',
    type: 'bloating',
    otherDescription: null,
    startedAt: { utc: start, tz: 'Europe/Madrid', offsetMin: 60 },
    localDate: '2026-12-10',
    intensity: 6,
    endedAtUtc: start + 150 * 60_000,
    autoClosed: false,
    notes: null,
  };

  it('shows type, intensity and duration at the start time', () => {
    expect(symptomToTimelineEntry(symptom)).toEqual({
      id: 's-1',
      kind: 'symptom',
      time: { utc: start, offsetMin: 60 },
      title: 'Hinchazón · intensidad 6 · 2 h 30 min',
    });
  });

  it('says when it is ongoing or was closed automatically', () => {
    expect(symptomToTimelineEntry({ ...symptom, endedAtUtc: null }).title).toBe(
      'Hinchazón · intensidad 6 · en curso',
    );
    expect(
      symptomToTimelineEntry({ ...symptom, endedAtUtc: start + 10 * 3_600_000, autoClosed: true })
        .title,
    ).toBe('Hinchazón · intensidad 6 · 10 h · cerrado automáticamente');
  });

  it('uses the description for "other"', () => {
    expect(
      symptomToTimelineEntry({ ...symptom, type: 'other', otherDescription: 'Pesadez' }).title,
    ).toBe('Pesadez · intensidad 6 · 2 h 30 min');
  });
});

describe('mealToTimelineEntry · recipe dishes (spec 3, US2.5, FR-019)', () => {
  it('shows a dish on the meal line with its portion and the "Receta" mark, without ingredients', () => {
    const entry = mealToTimelineEntry({
      ...base,
      items: [
        {
          id: 'i1',
          name: 'Lentejas de prueba',
          portion: 'normal',
          recipe: { modified: false, active: true },
        },
        { id: 'i2', name: 'Pan', portion: null },
      ],
    });
    expect(entry.title).toBe('Desayuno · Lentejas de prueba (normal, receta), Pan');
  });

  it('marks a dish without portion too', () => {
    const entry = mealToTimelineEntry({
      ...base,
      mealType: null,
      items: [
        {
          id: 'i1',
          name: 'Lentejas de prueba',
          portion: null,
          recipe: { modified: false, active: false },
        },
      ],
    });
    expect(entry.title).toBe('Lentejas de prueba (receta)');
  });

  it('an adjusted dish also says "modificado" (US3.3, FR-019)', () => {
    const entry = mealToTimelineEntry({
      ...base,
      mealType: null,
      items: [
        {
          id: 'i1',
          name: 'Lentejas de prueba',
          portion: 'normal',
          recipe: { modified: true, active: true },
        },
      ],
    });
    expect(entry.title).toBe('Lentejas de prueba (normal, receta, modificado)');
  });
});
