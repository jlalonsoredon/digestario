import { openTestDatabase } from '../../test/test-database';
import type { LookupResult } from '@/network/off-client';
import { createBarcodeNameRepository } from '@/storage/repositories/barcode-name-repository';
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
