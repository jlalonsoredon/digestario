import { openTestDatabase } from '../../test/test-database';
import type { OffIngredientPart } from '@/domain/off-ingredients';
import type { OffProductData } from '@/domain/off-product';
import type { LookupResult, OffClient } from '@/network/off-client';
import { createOffProductRepository } from '@/storage/repositories/off-product-repository';

import { createEnsureBreakdown } from './ensure-breakdown';

const T1 = Date.parse('2026-12-12T10:00:00Z');
const T2 = Date.parse('2026-12-14T10:00:00Z');
const CODE = '2000000000053';

const PARTS: OffIngredientPart[] = [
  {
    position: 0,
    parentPosition: null,
    depth: 0,
    offId: 'en:tomato',
    text: 'Tomate',
    percentEstimate: 80,
    inTaxonomy: true,
  },
  {
    position: 1,
    parentPosition: null,
    depth: 0,
    offId: 'en:onion',
    text: 'cebolla',
    percentEstimate: 3,
    inTaxonomy: true,
  },
];

const PRODUCT: OffProductData = {
  barcode: CODE,
  productName: 'Tomate frito de prueba',
  productNameEs: null,
  brands: null,
  quantity: null,
  ingredientsText: 'Tomate, cebolla',
  allergens: [],
  traces: [],
};

async function setup(
  answer: LookupResult = { kind: 'found', product: { ...PRODUCT, breakdown: PARTS } },
) {
  const db = await openTestDatabase();
  let now = T1;
  const offProducts = createOffProductRepository(db, { now: () => now });
  const lookup = jest.fn<Promise<LookupResult>, [string]>(() => Promise.resolve(answer));
  const client: OffClient = { lookup };
  const allowNetwork = jest.fn(() => Promise.resolve(true));
  const ensure = createEnsureBreakdown({ offProducts, client, allowNetwork });
  return {
    db,
    offProducts,
    lookup,
    allowNetwork,
    ensure,
    later: () => {
      now = T2;
    },
  };
}

describe('ensureBreakdown (FR-026, FR-027, contracts/storage.md)', () => {
  it('a code without saved product data is "missing": it can be looked up again, but not by itself', async () => {
    const { ensure, lookup, allowNetwork } = await setup();
    expect(await ensure(CODE)).toEqual({ status: 'missing' });
    expect(await ensure(CODE, { offline: true })).toEqual({ status: 'missing' });
    expect(lookup).not.toHaveBeenCalled();
    expect(allowNetwork).not.toHaveBeenCalled();
  });

  it('uses the saved breakdown without any lookup once it was requested', async () => {
    const { ensure, offProducts, lookup, allowNetwork } = await setup();
    await offProducts.save({ ...PRODUCT, breakdown: PARTS });
    expect(await ensure(CODE)).toMatchObject({ status: 'available', parts: PARTS });
    await offProducts.save({ ...PRODUCT, breakdown: null });
    expect(await ensure(CODE)).toMatchObject({ status: 'available', parts: null });
    expect(lookup).not.toHaveBeenCalled();
    expect(allowNetwork).not.toHaveBeenCalled();
  });

  it('looks up once a product saved before spec 3, and keeps the answer', async () => {
    const { ensure, offProducts, lookup, later } = await setup();
    await offProducts.save(PRODUCT); // spec 2 data: ingredients never requested
    later();

    const result = await ensure(CODE);

    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith(CODE);
    expect(result).toMatchObject({
      status: 'available',
      parts: PARTS,
      product: { barcode: CODE, fetchedAtUtc: T2 },
    });
    expect(await offProducts.getBreakdown(CODE)).toEqual({ requested: true, parts: PARTS });

    await ensure(CODE);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('makes no connection when lookups are not allowed', async () => {
    const { ensure, offProducts, lookup, allowNetwork } = await setup();
    await offProducts.save(PRODUCT);
    allowNetwork.mockResolvedValue(false);

    expect(await ensure(CODE)).toMatchObject({ status: 'unavailable', product: { barcode: CODE } });
    expect(lookup).not.toHaveBeenCalled();
    expect(await offProducts.getBreakdown(CODE)).toEqual({ requested: false, parts: null });
  });

  it.each([
    [{ kind: 'failed', reason: 'network' } as const, 'network'],
    [{ kind: 'failed', reason: 'timeout' } as const, 'timeout'],
    [{ kind: 'failed', reason: 'server' } as const, 'server'],
    [{ kind: 'not_found' } as const, 'not_found'],
  ])(
    'reports a failed lookup (%p) without retrying or changing the saved data',
    async (answer, reason) => {
      const { ensure, offProducts, lookup } = await setup(answer);
      await offProducts.save(PRODUCT);

      expect(await ensure(CODE)).toMatchObject({
        status: 'failed',
        reason,
        product: { barcode: CODE },
      });
      expect(lookup).toHaveBeenCalledTimes(1);
      expect(await offProducts.getBreakdown(CODE)).toEqual({ requested: false, parts: null });
    },
  );

  it('looks up again on "Volver a consultar" (force), respecting the permission', async () => {
    const { ensure, offProducts, lookup, allowNetwork } = await setup();
    await offProducts.save({ ...PRODUCT, breakdown: null });

    expect(await ensure(CODE, { force: true })).toMatchObject({
      status: 'available',
      parts: PARTS,
    });
    expect(lookup).toHaveBeenCalledTimes(1);

    allowNetwork.mockResolvedValue(false);
    expect(await ensure(CODE, { force: true })).toMatchObject({ status: 'unavailable' });
    expect(lookup).toHaveBeenCalledTimes(1);
  });
});

describe('ensureBreakdown · offline (opening a saved recipe)', () => {
  it('returns what is saved and never connects, not even for an old product', async () => {
    const { ensure, offProducts, lookup, allowNetwork } = await setup();
    await offProducts.save(PRODUCT); // spec 2 data: breakdown never requested
    expect(await ensure(CODE, { offline: true })).toEqual({
      status: 'unavailable',
      product: { ...PRODUCT, fetchedAtUtc: T1 },
    });
    await offProducts.save({ ...PRODUCT, breakdown: PARTS });
    expect(await ensure(CODE, { offline: true })).toEqual({
      status: 'available',
      product: { ...PRODUCT, fetchedAtUtc: T1 },
      parts: PARTS,
    });
    expect(lookup).not.toHaveBeenCalled();
    expect(allowNetwork).not.toHaveBeenCalled();
  });
});

describe('ensureBreakdown · "Volver a consultar" for a code without saved data (FR-027, R3)', () => {
  it('looks it up once, saves the product and returns its breakdown', async () => {
    const { ensure, offProducts, lookup } = await setup();
    expect(await ensure(CODE, { force: true })).toEqual({
      status: 'available',
      product: { ...PRODUCT, fetchedAtUtc: T1 },
      parts: PARTS,
    });
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(await offProducts.getBreakdown(CODE)).toEqual({ requested: true, parts: PARTS });
  });

  it('a failed lookup saves nothing and can be tried again', async () => {
    const { ensure, offProducts } = await setup({ kind: 'failed', reason: 'network' });
    expect(await ensure(CODE, { force: true })).toEqual({
      status: 'failed',
      product: null,
      reason: 'network',
    });
    expect(await offProducts.get(CODE)).toBeNull();
  });

  it('a code Open Food Facts does not know is "not_found"', async () => {
    const { ensure } = await setup({ kind: 'not_found' });
    expect(await ensure(CODE, { force: true })).toEqual({
      status: 'failed',
      product: null,
      reason: 'not_found',
    });
  });

  it('with lookups off it does not connect', async () => {
    const { ensure, lookup, allowNetwork } = await setup();
    allowNetwork.mockResolvedValue(false);
    expect(await ensure(CODE, { force: true })).toEqual({ status: 'unavailable', product: null });
    expect(lookup).not.toHaveBeenCalled();
  });
});
