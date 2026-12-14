import { openTestDatabase } from '../../../test/test-database';
import { createOffProductRepository } from './off-product-repository';
import { createBarcodeNameRepository } from './barcode-name-repository';

const T1 = Date.parse('2026-12-12T10:00:00Z');
const T2 = Date.parse('2026-12-13T10:00:00Z');
const CODE = '2000000000015';

const PRODUCT = {
  barcode: CODE,
  productName: 'Plain yogurt',
  productNameEs: 'Yogur natural de prueba',
  brands: 'Marca Ficticia',
  quantity: '4 x 125 g',
  ingredientsText: 'Leche, fermentos lácticos',
  allergens: ['en:milk'],
  traces: [],
};

describe('OffProductRepository (contracts/storage.md)', () => {
  it('saves and reads a product, keeping null apart from empty lists', async () => {
    const db = await openTestDatabase();
    const repo = createOffProductRepository(db, { now: () => T1 });
    expect(await repo.get(CODE)).toBeNull();

    await repo.save({ ...PRODUCT, brands: null, traces: null });
    expect(await repo.get(CODE)).toEqual({
      ...PRODUCT,
      brands: null,
      traces: null,
      fetchedAtUtc: T1,
    });

    await repo.save(PRODUCT);
    expect((await repo.get(CODE))?.traces).toEqual([]);
  });

  it('replaces the product when it is updated', async () => {
    const db = await openTestDatabase();
    let now = T1;
    const repo = createOffProductRepository(db, { now: () => now });
    await repo.save(PRODUCT);
    now = T2;
    await repo.save({ ...PRODUCT, productNameEs: 'Yogur natural nuevo' });
    expect(await repo.get(CODE)).toMatchObject({
      productNameEs: 'Yogur natural nuevo',
      fetchedAtUtc: T2,
    });
    const rows = await db.all('SELECT barcode FROM off_product');
    expect(rows).toHaveLength(1);
  });
});

describe('OffProductRepository · breakdown (spec 3, FR-025, research R3)', () => {
  const FLAT = '2000000000053';
  const part = (position: number, text: string, parentPosition: number | null = null) => ({
    position,
    parentPosition,
    depth: parentPosition === null ? 0 : 1,
    offId: `en:${text}`,
    text,
    percentEstimate: null,
    inTaxonomy: true,
  });
  const TOMATO = { ...PRODUCT, barcode: FLAT, productName: 'Tomate frito de prueba' };

  it('stores the breakdown and marks the ingredients as requested', async () => {
    const db = await openTestDatabase();
    const repo = createOffProductRepository(db, { now: () => T1 });
    expect(await repo.getBreakdown(FLAT)).toBeNull();

    const parts = [part(0, 'chocolate'), part(1, 'cacao', 0), part(2, 'sal')];
    await repo.save({ ...TOMATO, breakdown: parts });
    expect(await repo.getBreakdown(FLAT)).toEqual({ requested: true, parts });
  });

  it('replaces the whole breakdown when the product is saved again', async () => {
    const db = await openTestDatabase();
    const repo = createOffProductRepository(db, { now: () => T1 });
    await repo.save({ ...TOMATO, breakdown: [part(0, 'tomate'), part(1, 'sal')] });
    await repo.save({ ...TOMATO, breakdown: [part(0, 'agua')] });
    expect(await repo.getBreakdown(FLAT)).toEqual({ requested: true, parts: [part(0, 'agua')] });
    await repo.save({ ...TOMATO, breakdown: null });
    expect(await repo.getBreakdown(FLAT)).toEqual({ requested: true, parts: null });
    expect(await db.all('SELECT barcode FROM off_product_ingredient')).toEqual([]);
  });

  it('treats a product saved before spec 3 as "ingredients not requested"', async () => {
    const db = await openTestDatabase();
    await db.run(
      `INSERT INTO off_product (barcode, product_name, product_name_es, brands, quantity,
         ingredients_text, allergens_tags, traces_tags, fetched_at_utc)
       VALUES (?, 'Plain yogurt', NULL, NULL, NULL, NULL, NULL, NULL, ?)`,
      [CODE, T1],
    );
    const repo = createOffProductRepository(db, { now: () => T1 });
    expect(await repo.getBreakdown(CODE)).toEqual({ requested: false, parts: null });
  });

  it('leaves the breakdown as it was when the data carries none (spec 2 callers)', async () => {
    const db = await openTestDatabase();
    const repo = createOffProductRepository(db, { now: () => T1 });
    await repo.save(PRODUCT);
    expect(await repo.getBreakdown(CODE)).toEqual({ requested: false, parts: null });
    await repo.save({ ...PRODUCT, breakdown: [part(0, 'leche')] });
    await repo.save(PRODUCT);
    expect(await repo.getBreakdown(CODE)).toEqual({ requested: true, parts: [part(0, 'leche')] });
  });
});

describe('BarcodeNameRepository', () => {
  it('reads my name for a code', async () => {
    const db = await openTestDatabase();
    const repo = createBarcodeNameRepository(db);
    expect(await repo.get(CODE)).toBeNull();
    await db.run('INSERT INTO barcode_name (barcode, name, updated_at_utc) VALUES (?, ?, ?)', [
      CODE,
      'Yogur',
      T1,
    ]);
    expect(await repo.get(CODE)).toBe('Yogur');
  });
});
