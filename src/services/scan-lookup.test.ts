import { openTestDatabase } from '../../test/test-database';
import type { LookupResult } from '@/network/off-client';
import { createBarcodeNameRepository } from '@/storage/repositories/barcode-name-repository';
import { createOffProductRepository } from '@/storage/repositories/off-product-repository';

import { createScanLookup } from './scan-lookup';

// Fictitious product in the GS1 internal range (CLAUDE.md rule 7).
const NOW = Date.parse('2026-12-12T10:00:00Z');
const CODE = '2000000000015';
const PRODUCT = {
  barcode: CODE,
  productName: 'Plain yogurt',
  productNameEs: 'Yogur natural de prueba',
  brands: 'Marca Ficticia',
  quantity: '125 g',
  ingredientsText: null,
  allergens: ['en:milk'],
  traces: [],
};

async function setup(options: { answer?: LookupResult; allow?: boolean } = {}) {
  const db = await openTestDatabase();
  const offProducts = createOffProductRepository(db, { now: () => NOW });
  const barcodeNames = createBarcodeNameRepository(db);
  const answer = options.answer ?? { kind: 'found', product: PRODUCT };
  const lookup = jest.fn(async (_barcode: string) => answer);
  const allowNetwork = jest.fn(async () => options.allow ?? true);
  const scan = createScanLookup({ offProducts, barcodeNames, lookup, allowNetwork });
  const nameCode = (name: string) =>
    db.run('INSERT INTO barcode_name (barcode, name, updated_at_utc) VALUES (?, ?, ?)', [
      CODE,
      name,
      NOW,
    ]);
  return { offProducts, lookup, allowNetwork, scan, nameCode };
}

describe('lookup for the result panel (spec 2 US7, FR-011, FR-017, FR-036)', () => {
  it('my name first, with the saved product, without asking or looking up', async () => {
    const { offProducts, lookup, allowNetwork, scan, nameCode } = await setup();
    await offProducts.save(PRODUCT);
    await nameCode('Mi yogur');

    expect(await scan.lookup(CODE)).toEqual({
      kind: 'mine',
      name: 'Mi yogur',
      product: expect.objectContaining({ brands: 'Marca Ficticia', quantity: '125 g' }),
    });
    expect(allowNetwork).not.toHaveBeenCalled();
    expect(lookup).not.toHaveBeenCalled();
  });

  it('my name without a saved product', async () => {
    const { lookup, allowNetwork, scan, nameCode } = await setup();
    await nameCode('Mi yogur');
    expect(await scan.lookup(CODE)).toEqual({ kind: 'mine', name: 'Mi yogur', product: null });
    expect(allowNetwork).not.toHaveBeenCalled();
    expect(lookup).not.toHaveBeenCalled();
  });

  it('then the saved product, without asking or looking up', async () => {
    const { offProducts, lookup, allowNetwork, scan } = await setup();
    await offProducts.save(PRODUCT);
    expect(await scan.lookup(CODE)).toEqual({
      kind: 'found',
      name: 'Yogur natural de prueba',
      product: expect.objectContaining({ barcode: CODE, productName: 'Plain yogurt' }),
    });
    expect(allowNetwork).not.toHaveBeenCalled();
    expect(lookup).not.toHaveBeenCalled();
  });

  it('then asks the notice and looks up; the product found is kept', async () => {
    const { offProducts, lookup, allowNetwork, scan } = await setup();
    expect(await scan.lookup(CODE)).toEqual({
      kind: 'found',
      name: 'Yogur natural de prueba',
      product: expect.objectContaining({ brands: 'Marca Ficticia' }),
    });
    expect(allowNetwork).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith(CODE);
    expect(await offProducts.get(CODE)).toMatchObject({ productNameEs: 'Yogur natural de prueba' });
  });

  it('a product without any name is found with no name to add', async () => {
    const { scan } = await setup({
      answer: { kind: 'found', product: { ...PRODUCT, productName: null, productNameEs: null } },
    });
    expect(await scan.lookup(CODE)).toMatchObject({ kind: 'found', name: null });
  });

  it('not found', async () => {
    const { scan } = await setup({ answer: { kind: 'not_found' } });
    expect(await scan.lookup(CODE)).toEqual({ kind: 'not_found' });
  });

  it.each(['network', 'timeout', 'server'] as const)('failed lookup (%s)', async (reason) => {
    const { offProducts, scan } = await setup({ answer: { kind: 'failed', reason } });
    expect(await scan.lookup(CODE)).toEqual({ kind: 'failed', reason });
    expect(await offProducts.get(CODE)).toBeNull();
  });

  it('lookups disabled or the notice rejected: no connection', async () => {
    const { lookup, scan } = await setup({ allow: false });
    expect(await scan.lookup(CODE)).toEqual({ kind: 'disabled' });
    expect(lookup).not.toHaveBeenCalled();
  });

  it('each call is a new attempt ("Reintentar", FR-019)', async () => {
    const { lookup, scan } = await setup({ answer: { kind: 'failed', reason: 'network' } });
    await scan.lookup(CODE);
    await scan.lookup(CODE);
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});
