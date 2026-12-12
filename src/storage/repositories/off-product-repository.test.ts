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
