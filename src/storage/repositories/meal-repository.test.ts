import type { MealInput } from '@/domain/meal';
import type { SqlDriver } from '@/storage/sql-driver';

import { openTestDatabase, sequentialIds } from '../../../test/test-database';
import { createBarcodeNameRepository } from './barcode-name-repository';
import { createMealRepository } from './meal-repository';
import { createOffProductRepository } from './off-product-repository';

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

describe('MealRepository editing (FR-024 to FR-026)', () => {
  async function setup() {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });
    return { db, repo };
  }

  it('reads one meal by id', async () => {
    const { repo } = await setup();
    const created = await repo.create(meal('2026-12-10T07:15:00Z', ['Pan', 'Tomate']));
    expect(await repo.get(created.id)).toEqual(created);
    expect(await repo.get('missing')).toBeNull();
  });

  it('updates the meal and replaces its foods', async () => {
    const { db, repo } = await setup();
    const created = await repo.create(meal('2026-12-10T07:15:00Z', ['Pan', 'Tomate']));

    const updated = await repo.update(
      created.id,
      meal('2026-12-10T07:15:00Z', [], {
        mealType: 'breakfast',
        items: [
          { name: 'Pan', portion: 'large' },
          { name: 'Aceite', portion: null },
          { name: 'Zumo de naranja', portion: 'small' },
        ],
      }),
    );

    expect(updated.mealType).toBe('breakfast');
    expect(updated.items.map((item) => [item.name, item.portion])).toEqual([
      ['Pan', 'large'],
      ['Aceite', null],
      ['Zumo de naranja', 'small'],
    ]);
    expect(await repo.get(created.id)).toEqual(updated);
    expect(await count(db, 'meal_item')).toBe(3);
  });

  it('never leaves a meal without foods', async () => {
    const { db, repo } = await setup();
    const created = await repo.create(meal('2026-12-10T07:15:00Z', ['Pan']));
    await expect(repo.update(created.id, meal('2026-12-10T07:15:00Z', []))).rejects.toMatchObject({
      code: 'meal.noItems',
    });
    expect(await count(db, 'meal_item')).toBe(1);
  });

  it('moves the meal to its new local day when the time changes (scenario 6)', async () => {
    const { repo } = await setup();
    const created = await repo.create(meal('2026-12-10T07:15:00Z', ['Pan']));
    await repo.update(created.id, meal('2026-12-08T19:00:00Z', ['Pan']));
    expect(await repo.listByLocalDate('2026-12-10')).toEqual([]);
    expect((await repo.listByLocalDate('2026-12-08')).map((m) => m.id)).toEqual([created.id]);
  });

  it('deletes a meal and its foods for good', async () => {
    const { db, repo } = await setup();
    const created = await repo.create(meal('2026-12-10T07:15:00Z', ['Pan', 'Tomate']));
    await repo.delete(created.id);
    expect(await repo.get(created.id)).toBeNull();
    expect(await count(db, 'meal')).toBe(0);
    expect(await count(db, 'meal_item')).toBe(0);
  });

  it('forgets a hidden suggestion once no record uses it (FR-011)', async () => {
    const { db, repo } = await setup();
    const first = await repo.create(meal('2026-12-09T07:15:00Z', ['Yogurr']));
    const second = await repo.create(meal('2026-12-10T07:15:00Z', ['yogurr', 'Pan']));
    await db.run(
      "INSERT INTO hidden_food_suggestion (name_normalized, hidden_at_utc) VALUES ('yogurr', 0)",
    );

    await repo.delete(first.id);
    expect(await count(db, 'hidden_food_suggestion')).toBe(1); // still used by the second meal

    await repo.update(second.id, meal('2026-12-10T07:15:00Z', ['Yogur', 'Pan']));
    expect(await count(db, 'hidden_food_suggestion')).toBe(0);
  });
});

describe('MealRepository · barcodes (spec 2, FR-013, FR-014)', () => {
  // Fictitious codes in the GS1 internal range 200-299.
  const CODE = '2000000000015';
  const OTHER = '2000000000022';

  async function barcodeSetup() {
    const db = await openTestDatabase();
    const repo = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });
    const offProducts = createOffProductRepository(db, { now: () => NOW });
    const barcodeNames = createBarcodeNameRepository(db);
    return { db, repo, offProducts, barcodeNames };
  }

  function offProduct(barcode: string, productName: string | null) {
    return {
      barcode,
      productName,
      productNameEs: null,
      brands: null,
      quantity: null,
      ingredientsText: null,
      allergens: null,
      traces: null,
    };
  }

  function scanned(name: string, barcode: string): MealInput {
    return meal('2026-12-10T13:00:00Z', [], {
      items: [
        { name, portion: 'normal', barcode },
        { name: 'Agua', portion: null },
      ],
    });
  }

  it('stores and returns the code of a scanned food, and none for a typed one', async () => {
    const { repo } = await barcodeSetup();
    const created = await repo.create(scanned('Galletas', CODE));
    expect(created.items.map((item) => item.barcode)).toEqual([CODE, undefined]);
    expect(await repo.get(created.id)).toEqual(created);
    expect(await repo.listByLocalDate('2026-12-10')).toEqual([created]);
  });

  it('keeps or changes the code when the meal is edited', async () => {
    const { repo } = await barcodeSetup();
    const created = await repo.create(scanned('Galletas', CODE));
    const updated = await repo.update(created.id, scanned('Galletas', OTHER));
    expect(updated.items[0]?.barcode).toBe(OTHER);
    expect(await repo.get(created.id)).toEqual(updated);
  });

  it('rejects a code that is not a valid normalized barcode and stores nothing', async () => {
    const { db, repo } = await barcodeSetup();
    await expect(repo.create(scanned('Galletas', '2000000000016'))).rejects.toMatchObject({
      code: 'barcode.invalid',
    });
    await expect(repo.create(scanned('Galletas', '200000000011'))).rejects.toMatchObject({
      code: 'barcode.invalid',
    });
    expect(await count(db, 'meal')).toBe(0);
    expect(await count(db, 'barcode_name')).toBe(0);
  });

  it('remembers my name when there is no Open Food Facts product', async () => {
    const { repo, barcodeNames } = await barcodeSetup();
    await repo.create(scanned('Galletas de prueba', CODE));
    expect(await barcodeNames.get(CODE)).toBe('Galletas de prueba');
  });

  it('remembers no name when it matches the Open Food Facts one', async () => {
    const { db, repo, offProducts } = await barcodeSetup();
    await offProducts.save(offProduct(CODE, 'Galletas María'));
    await repo.create(scanned('galletas  MARÍA', CODE));
    expect(await count(db, 'barcode_name')).toBe(0);
  });

  it('remembers my name when it differs, and the last one wins', async () => {
    const { repo, offProducts, barcodeNames } = await barcodeSetup();
    await offProducts.save(offProduct(CODE, 'Galletas María'));
    await repo.create(scanned('Mis galletas', CODE));
    expect(await barcodeNames.get(CODE)).toBe('Mis galletas');
    const second = await repo.create(scanned('Galletas María', CODE));
    expect(await barcodeNames.get(CODE)).toBe('Galletas María'); // already had a name of mine
    await repo.update(second.id, scanned('Galletas del desayuno', CODE));
    expect(await barcodeNames.get(CODE)).toBe('Galletas del desayuno');
  });

  it('saves the name rule with the meal: nothing is remembered if the meal fails', async () => {
    const { db, repo } = await barcodeSetup();
    const input = scanned('Galletas', CODE);
    await expect(
      repo.create({ ...input, eatenAt: { ...input.eatenAt, utc: NOW + 3_600_000 } }),
    ).rejects.toBeDefined();
    expect(await count(db, 'barcode_name')).toBe(0);
  });

  it('keeps the saved meal unchanged when the product or my name change later', async () => {
    const { db, repo, offProducts } = await barcodeSetup();
    const created = await repo.create(scanned('Galletas', CODE));
    await offProducts.save(offProduct(CODE, 'Otro nombre'));
    await db.run("UPDATE barcode_name SET name = 'Cambiado' WHERE barcode = ?", [CODE]);
    expect(await repo.get(created.id)).toEqual(created);
  });
});
