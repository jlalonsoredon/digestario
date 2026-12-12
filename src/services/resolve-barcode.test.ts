import { openTestDatabase } from '../../test/test-database';
import type { MealInput } from '@/domain/meal';
import type { LookupResult } from '@/network/off-client';
import { createBarcodeNameRepository } from '@/storage/repositories/barcode-name-repository';
import { createMealRepository } from '@/storage/repositories/meal-repository';
import { createOffProductRepository } from '@/storage/repositories/off-product-repository';

import { createBarcodeResolver } from './resolve-barcode';

const NOW = Date.parse('2026-12-12T10:00:00Z');
const CODE = '2000000000015';
const PRODUCT = {
  barcode: CODE,
  productName: 'Plain yogurt',
  productNameEs: 'Yogur natural de prueba',
  brands: null,
  quantity: null,
  ingredientsText: null,
  allergens: null,
  traces: null,
};

async function setup(answer: LookupResult = { kind: 'found', product: PRODUCT }) {
  const db = await openTestDatabase();
  const offProducts = createOffProductRepository(db, { now: () => NOW });
  const barcodeNames = createBarcodeNameRepository(db);
  const lookup = jest.fn(async (_barcode: string) => answer);
  const resolver = createBarcodeResolver({ offProducts, barcodeNames, lookup });
  return { db, offProducts, lookup, resolver };
}

describe('resolving a code (FR-011, contracts/off-client.md)', () => {
  it('uses my name first, without any lookup', async () => {
    const { db, offProducts, lookup, resolver } = await setup();
    await offProducts.save(PRODUCT);
    await db.run('INSERT INTO barcode_name (barcode, name, updated_at_utc) VALUES (?, ?, ?)', [
      CODE,
      'Yogur',
      NOW,
    ]);
    expect(await resolver.resolve(CODE, { allowNetwork: true })).toEqual({
      name: 'Yogur',
      source: 'user',
    });
    expect(lookup).not.toHaveBeenCalled();
  });

  it('then the saved product, without any lookup', async () => {
    const { offProducts, lookup, resolver } = await setup();
    await offProducts.save(PRODUCT);
    expect(await resolver.resolve(CODE, { allowNetwork: true })).toEqual({
      name: 'Yogur natural de prueba',
      source: 'off',
    });
    expect(lookup).not.toHaveBeenCalled();
  });

  it('then asks Open Food Facts and keeps what it finds', async () => {
    const { offProducts, lookup, resolver } = await setup();
    const result = await resolver.resolve(CODE, { allowNetwork: true });
    expect(lookup).toHaveBeenCalledWith(CODE);
    expect(result).toEqual({
      name: 'Yogur natural de prueba',
      source: 'off',
      lookup: { kind: 'found', product: PRODUCT },
    });
    expect(await offProducts.get(CODE)).toMatchObject({ productNameEs: 'Yogur natural de prueba' });
  });

  it('never connects when the network is not allowed', async () => {
    const { lookup, resolver } = await setup();
    expect(await resolver.resolve(CODE, { allowNetwork: false })).toEqual({
      name: null,
      source: null,
    });
    expect(lookup).not.toHaveBeenCalled();
  });

  it.each([
    [{ kind: 'not_found' }],
    [{ kind: 'failed', reason: 'network' }],
    [{ kind: 'failed', reason: 'timeout' }],
    [{ kind: 'failed', reason: 'server' }],
  ] as [LookupResult][])('saves nothing when the lookup gives %o', async (answer) => {
    const { db, resolver } = await setup(answer);
    expect(await resolver.resolve(CODE, { allowNetwork: true })).toEqual({
      name: null,
      source: null,
      lookup: answer,
    });
    expect(await db.all('SELECT barcode FROM off_product')).toEqual([]);
  });

  it('reports a found product without any name as Open Food Facts data with no name', async () => {
    const { resolver } = await setup({
      kind: 'found',
      product: { ...PRODUCT, productName: null, productNameEs: null },
    });
    expect(await resolver.resolve(CODE, { allowNetwork: true })).toMatchObject({
      name: null,
      source: 'off',
    });
  });
});

describe('my names after saving meals (FR-014, FR-015)', () => {
  const MADRID = { tz: 'Europe/Madrid', offsetMin: 60 };

  async function withMeals(answer: LookupResult = { kind: 'not_found' }) {
    const base = await setup(answer);
    let next = 0;
    const meals = createMealRepository(base.db, {
      newId: () => `id-${++next}`,
      now: () => NOW,
    });
    const save = (items: MealInput['items']) =>
      meals.create({
        eatenAt: { utc: NOW - 3_600_000, ...MADRID },
        mealType: null,
        items,
        notes: '',
      });
    return { ...base, save };
  }

  it('proposes my name on the next scan, without asking Open Food Facts', async () => {
    const { lookup, resolver, save } = await withMeals();
    expect(await resolver.resolve(CODE, { allowNetwork: true })).toMatchObject({ name: null });
    expect(lookup).toHaveBeenCalledTimes(1);

    await save([{ name: 'Ñoquis de prueba', portion: 'normal', barcode: CODE }]);
    expect(await resolver.resolve(CODE, { allowNetwork: true })).toEqual({
      name: 'Ñoquis de prueba',
      source: 'user',
    });
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('the last name I saved for a code wins', async () => {
    const { resolver, save } = await withMeals();
    await save([{ name: 'Ñoquis', portion: null, barcode: CODE }]);
    await save([{ name: 'Ñoquis de patata', portion: null, barcode: CODE }]);
    expect(await resolver.resolve(CODE, { allowNetwork: false })).toMatchObject({
      name: 'Ñoquis de patata',
      source: 'user',
    });
  });

  it('a food picked from the suggestions has no code, so nothing is linked', async () => {
    const { db, resolver, save } = await withMeals();
    await save([{ name: 'Ñoquis de prueba', portion: null }]);
    const row = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM barcode_name');
    expect(row?.n).toBe(0);
    expect(await resolver.resolve(CODE, { allowNetwork: false })).toEqual({
      name: null,
      source: null,
    });
  });
});

describe('deleting meals keeps product data (US6, scenario 2; FR-024)', () => {
  it('deleting every meal of a code keeps its product and my name', async () => {
    const { db, offProducts, lookup, resolver } = await setup();
    await offProducts.save(PRODUCT);
    let next = 0;
    const meals = createMealRepository(db, { newId: () => `m-${++next}`, now: () => NOW });
    const meal = await meals.create({
      eatenAt: { utc: NOW - 3_600_000, tz: 'Europe/Madrid', offsetMin: 60 },
      mealType: null,
      items: [{ name: 'Mi yogur', portion: null, barcode: CODE }],
      notes: '',
    });

    await meals.delete(meal.id);

    expect(await offProducts.get(CODE)).toMatchObject({ productNameEs: 'Yogur natural de prueba' });
    expect(await resolver.resolve(CODE, { allowNetwork: true })).toEqual({
      name: 'Mi yogur',
      source: 'user',
    });
    expect(lookup).not.toHaveBeenCalled();
  });
});
