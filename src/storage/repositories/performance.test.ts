import { buildDishSnapshot } from '@/domain/dish';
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

/** A valid EAN-13 in the GS1 internal range 200-299 (never a real product). */
function fakeEan13(twelve: string): string {
  const sum = [...twelve].reduce(
    (total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 1 : 3),
    0,
  );
  return twelve + String((10 - (sum % 10)) % 10);
}

// Spec 3: fictitious products with a 30-part breakdown each (CLAUDE.md rule 7).
function breakdownOf(size: number) {
  return Array.from({ length: size }, (_, position) => ({
    position,
    parentPosition: position % 5 === 0 ? null : position - (position % 5),
    depth: position % 5 === 0 ? 0 : 1,
    offId: `en:ingrediente-${position}`,
    text: `ingrediente ${position}`,
    percentEstimate: 100 / size,
    inTaxonomy: true,
  }));
}

async function recipeWithProducts(repos: ReturnType<typeof createRepositories>) {
  const lines = [];
  for (let i = 0; i < 20; i++) {
    const barcode = fakeEan13(`299000000${String(i).padStart(3, '0')}`);
    await repos.offProducts.save({
      barcode,
      productName: `Producto ${i}`,
      productNameEs: `Producto de prueba ${i}`,
      brands: 'Marca Ficticia',
      quantity: '500 g',
      ingredientsText: 'ingredientes de prueba',
      allergens: [],
      traces: [],
      breakdown: breakdownOf(30),
    });
    lines.push({
      ingredient: { kind: 'new' as const, name: `Producto de prueba ${i}`, barcode },
      amount: { quantity: 50, unit: 'g' as const },
    });
  }
  return repos.recipes.create({
    name: 'Guiso grande de prueba',
    ingredients: lines,
    finalWeightG: 1000,
    notes: '',
  });
}

async function offDataOf(repos: ReturnType<typeof createRepositories>, barcodes: string[]) {
  const off: Record<
    string,
    {
      product: NonNullable<Awaited<ReturnType<typeof repos.offProducts.get>>>;
      breakdown: NonNullable<Awaited<ReturnType<typeof repos.offProducts.getBreakdown>>>['parts'];
    }
  > = {};
  for (const barcode of barcodes) {
    const product = await repos.offProducts.get(barcode);
    const breakdown = await repos.offProducts.getBreakdown(barcode);
    if (product !== null) off[barcode] = { product, breakdown: breakdown?.parts ?? null };
  }
  return off;
}

describe('a recipe of 20 products with 30-part breakdowns (spec 3, SC-004)', () => {
  it('opening the recipe and unfolding its dish take less than 1 s in Node', async () => {
    const repos = await yearOfData();
    const recipe = await recipeWithProducts(repos);
    const barcodes = recipe.ingredients.map((line) => line.barcode!);
    const meal = await repos.meals.create({
      eatenAt: { utc: START + 10 * DAY_MS, ...MADRID },
      mealType: 'lunch',
      items: [
        {
          name: recipe.name,
          portion: 'normal',
          dish: buildDishSnapshot(recipe, await offDataOf(repos, barcodes)),
        },
      ],
      notes: '',
    });

    const started = performance.now();
    const opened = await repos.recipes.get(recipe.id);
    const breakdowns = await Promise.all(
      barcodes.map((code) => repos.offProducts.getBreakdown(code)),
    );
    const saved = await repos.meals.get(meal.id);
    const elapsed = performance.now() - started;

    expect(opened?.ingredients).toHaveLength(20);
    expect(breakdowns.every((b) => b?.parts?.length === 30)).toBe(true);
    expect(
      saved?.items[0]?.dish?.ingredients.every((line) => line.off?.breakdown?.length === 30),
    ).toBe(true);
    expect(elapsed).toBeLessThan(1000);
  }, 120_000);
});

describe('loading a day with a year of data and recipe dishes (spec 3, SC-007)', () => {
  it('still takes less than 100 ms in Node', async () => {
    const repos = await yearOfData();
    const recipe = await recipeWithProducts(repos);
    const off = await offDataOf(
      repos,
      recipe.ingredients.map((line) => line.barcode!),
    );
    for (let d = 0; d < 330; d++) {
      await repos.meals.create({
        eatenAt: { utc: START + d * DAY_MS + 2 * 3_600_000, ...MADRID },
        mealType: 'dinner',
        items: [{ name: recipe.name, portion: 'normal', dish: buildDishSnapshot(recipe, off) }],
        notes: '',
      });
    }
    const date = addDays('2026-01-01', 200);

    const started = performance.now();
    const [meals, symptoms, status] = await Promise.all([
      repos.meals.listByLocalDate(date),
      repos.symptoms.listByLocalDate(date),
      repos.days.status(date),
    ]);
    const elapsed = performance.now() - started;

    expect(meals.some((meal) => meal.items.some((item) => item.recipe !== undefined))).toBe(true);
    expect(symptoms.length).toBeGreaterThan(0);
    expect(status).toBe('with_symptoms');
    expect(elapsed).toBeLessThan(100);
  }, 600_000);
});
