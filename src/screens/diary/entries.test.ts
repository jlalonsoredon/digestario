import type { Meal } from '@/storage/repositories/meal-repository';

import { mealToTimelineEntry } from './entries';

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
