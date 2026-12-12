import { addDays } from '@/domain/time';

import { openTestDatabase } from '../../../test/test-database';
import { createRepositories } from './index';

const DAY_MS = 86_400_000;
const START = Date.parse('2026-01-01T08:00:00Z');
const MADRID = { tz: 'Europe/Madrid', offsetMin: 60 };

// SC-007 reference: about one year of daily use, all fictitious (CLAUDE.md rule 7).
async function yearOfData() {
  const db = await openTestDatabase();
  let n = 0;
  const repos = createRepositories(db, {
    newId: () => `id-${++n}`,
    now: () => START + 400 * DAY_MS,
  });
  const foods = ['Pan', 'Arroz', 'Lentejas', 'Yogur natural', 'Manzana', 'Café con leche'];
  for (let i = 0; i < 1000; i++) {
    const day = START + Math.floor(i / 3) * DAY_MS;
    await repos.meals.create({
      eatenAt: { utc: day + (i % 3) * 5 * 3_600_000, ...MADRID },
      mealType: null,
      items: [
        { name: foods[i % foods.length] ?? 'Pan', portion: 'normal' },
        { name: foods[(i + 1) % foods.length] ?? 'Arroz', portion: null },
      ],
      notes: '',
    });
    await repos.symptoms.create({
      type: 'bloating',
      otherDescription: '',
      startedAt: { utc: day + (i % 3) * 5 * 3_600_000 + 3_600_000, ...MADRID },
      intensity: i % 11,
      end: { kind: 'duration', minutes: 30 },
      notes: '',
    });
  }
  return repos;
}

describe('loading a day with a year of data (SC-007)', () => {
  it('takes less than 100 ms in Node', async () => {
    const repos = await yearOfData();
    const date = addDays('2026-01-01', 200);

    const started = performance.now();
    const [meals, symptoms, status] = await Promise.all([
      repos.meals.listByLocalDate(date),
      repos.symptoms.listByLocalDate(date),
      repos.days.status(date),
    ]);
    const elapsed = performance.now() - started;

    expect(meals.length).toBeGreaterThan(0);
    expect(symptoms.length).toBeGreaterThan(0);
    expect(status).toBe('with_symptoms');
    expect(elapsed).toBeLessThan(100);
  }, 60_000);
});
