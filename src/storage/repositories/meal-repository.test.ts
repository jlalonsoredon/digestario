import type { MealInput } from '@/domain/meal';
import type { SqlDriver } from '@/storage/sql-driver';

import { openTestDatabase, sequentialIds } from '../../../test/test-database';
import { createMealRepository } from './meal-repository';

const NOW = Date.parse('2026-12-10T20:00:00Z');
const MADRID = { tz: 'Europe/Madrid', offsetMin: 60 };

// Fictitious records (CLAUDE.md rule 7).
function meal(iso: string, names: string[], overrides: Partial<MealInput> = {}): MealInput {
  return {
    eatenAt: { utc: Date.parse(iso), ...MADRID },
    mealType: null,
    items: names.map((name) => ({ name, portion: null })),
    notes: '',
    ...overrides,
  };
}

async function count(db: SqlDriver, table: string): Promise<number> {
  const row = await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
  return row?.n ?? -1;
}

describe('MealRepository', () => {
  it('creates a meal with its foods and lists it on its local day', async () => {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });

    const created = await repo.create(
      meal('2026-12-10T07:15:00Z', [], {
        mealType: 'breakfast',
        items: [
          { name: 'Café con leche', portion: 'normal' },
          { name: 'Tostada con aceite', portion: 'large' },
        ],
        notes: 'En casa',
      }),
    );

    expect(created).toEqual({
      id: 'id-1',
      eatenAt: { utc: Date.parse('2026-12-10T07:15:00Z'), ...MADRID },
      localDate: '2026-12-10',
      mealType: 'breakfast',
      notes: 'En casa',
      items: [
        { id: 'id-2', name: 'Café con leche', portion: 'normal' },
        { id: 'id-3', name: 'Tostada con aceite', portion: 'large' },
      ],
    });
    expect(await repo.listByLocalDate('2026-12-10')).toEqual([created]);
  });

  it('stores the normalized name and order of each food', async () => {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });
    await repo.create(meal('2026-12-10T13:00:00Z', ['Lentejas  CON chorizo', 'Agua']));

    const rows = await db.all<{ name_normalized: string; position: number }>(
      'SELECT name_normalized, position FROM meal_item ORDER BY position',
    );
    expect(rows).toEqual([
      { name_normalized: 'lentejas con chorizo', position: 0 },
      { name_normalized: 'agua', position: 1 },
    ]);
  });

  it('lists only the requested local day, ordered by time', async () => {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });
    await repo.create(meal('2026-12-10T13:00:00Z', ['Lentejas']));
    await repo.create(meal('2026-12-10T07:15:00Z', ['Tostada']));
    await repo.create(meal('2026-12-09T23:30:00Z', ['Infusión'])); // 00:30 local on the 10th
    await repo.create(meal('2026-12-09T19:00:00Z', ['Sopa'])); // the 9th

    const names = (await repo.listByLocalDate('2026-12-10')).map((m) => m.items[0]?.name);
    expect(names).toEqual(['Infusión', 'Tostada', 'Lentejas']);
  });

  it('validates before saving and stores nothing when invalid', async () => {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });

    await expect(repo.create(meal('2026-12-10T07:00:00Z', []))).rejects.toMatchObject({
      code: 'meal.noItems',
    });
    await expect(repo.create(meal('2026-12-10T21:00:00Z', ['Pan']))).rejects.toMatchObject({
      code: 'time.inFuture',
    });
    expect(await count(db, 'meal')).toBe(0);
  });

  it('saves a meal and its foods all together or not at all', async () => {
    const db = await openTestDatabase();
    const ids = ['meal-a', 'item-a', 'item-a']; // the repeated id makes the second food fail
    const repo = createMealRepository(db, { newId: () => ids.shift() ?? 'x', now: () => NOW });

    await expect(repo.create(meal('2026-12-10T07:00:00Z', ['Pan', 'Queso']))).rejects.toThrow();
    expect(await count(db, 'meal')).toBe(0);
    expect(await count(db, 'meal_item')).toBe(0);
  });
});
