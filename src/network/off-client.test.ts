import { readFileSync } from 'node:fs';
import path from 'node:path';

import { createOffClient, type FetchLike } from './off-client';

const FIXTURES = path.join(__dirname, '../../test/fixtures/off');
const fixture = (name: string) => readFileSync(path.join(FIXTURES, name), 'utf8');

const FULL = '2000000000015';
const PARTIAL = '2000000000022';
const EMPTY_LISTS = '2000000000039';
const UNKNOWN = '2000000000046';

function respond(status: number, body: string): ReturnType<FetchLike> {
  return Promise.resolve({ status, text: () => Promise.resolve(body) });
}

function client(fetch: FetchLike) {
  return createOffClient({ fetch, appVersion: '1.2.3' });
}

describe('Open Food Facts request (FR-016, contracts/off-client.md)', () => {
  it('asks the v3 API for the fields it keeps, identifying only the app', async () => {
    const fetch = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>(() =>
      respond(200, fixture('product-full.json')),
    );
    await client(fetch).lookup(FULL);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(
      `https://world.openfoodfacts.org/api/v3/product/${FULL}` +
        '?fields=code,product_name,product_name_es,brands,quantity,ingredients_text,' +
        'ingredients_text_es,allergens_tags,traces_tags,ingredients',
    );
    expect(init.method).toBe('GET');
    expect(init.headers).toEqual({
      'User-Agent': 'Digestario/1.2.3 (https://github.com/jlalonsoredon/digestario)',
    });
    expect(init.credentials).toBe('omit');
    expect(init.signal).toBeDefined();
  });
});

describe('Open Food Facts results', () => {
  it('maps a found product, preferring Spanish ingredients', async () => {
    const result = await client(() => respond(200, fixture('product-full.json'))).lookup(FULL);
    expect(result).toEqual({
      kind: 'found',
      product: {
        barcode: FULL,
        productName: 'Plain yogurt',
        productNameEs: 'Yogur natural de prueba',
        brands: 'Marca Ficticia',
        quantity: '4 x 125 g',
        ingredientsText: 'Leche, fermentos lácticos',
        allergens: ['en:milk'],
        traces: ['en:nuts'],
        breakdown: null,
      },
    });
  });

  it('turns missing or empty fields into null (unknown, not "none")', async () => {
    const result = await client(() => respond(200, fixture('product-partial.json'))).lookup(
      PARTIAL,
    );
    expect(result).toEqual({
      kind: 'found',
      product: {
        barcode: PARTIAL,
        productName: 'Test crackers',
        productNameEs: null,
        brands: null,
        quantity: null,
        ingredientsText: null,
        allergens: ['en:gluten'],
        traces: null,
        breakdown: null,
      },
    });
  });

  it('keeps empty allergen lists as empty lists', async () => {
    const result = await client(() => respond(200, fixture('product-empty-lists.json'))).lookup(
      EMPTY_LISTS,
    );
    expect(result).toMatchObject({
      kind: 'found',
      product: { ingredientsText: 'Agua', allergens: [], traces: [] },
    });
  });

  it('reports an unknown product', async () => {
    const result = await client(() => respond(404, fixture('not-found.json'))).lookup(UNKNOWN);
    expect(result).toEqual({ kind: 'not_found' });
  });

  it.each([
    ['a rate-limit answer', 503, '<html>Too many requests</html>'],
    ['a server error', 500, '{}'],
    ['a body that is not JSON', 200, fixture('invalid.txt')],
    ['a 200 without product', 200, '{"status":"failure"}'],
  ])('reports a server failure for %s', async (_case, status, body) => {
    const result = await client(() => respond(status, body)).lookup(FULL);
    expect(result).toEqual({ kind: 'failed', reason: 'server' });
  });

  it('reports a network failure', async () => {
    const result = await client(() =>
      Promise.reject(new TypeError('Network request failed')),
    ).lookup(FULL);
    expect(result).toEqual({ kind: 'failed', reason: 'network' });
  });
});

describe('structured ingredients (spec 3, FR-024, contracts/off-client.md)', () => {
  const FLAT = '2000000000053';
  const NESTED = '2000000000060';
  const EMPTY = '2000000000077';

  it('adds the breakdown of the product, in order', async () => {
    const result = await client(() => respond(200, fixture('product-breakdown-flat.json'))).lookup(
      FLAT,
    );
    expect(result).toMatchObject({
      kind: 'found',
      product: { barcode: FLAT, productName: 'Tomate frito de prueba' },
    });
    const breakdown = result.kind === 'found' ? result.product.breakdown : undefined;
    expect(breakdown?.map((part) => part.offId)).toEqual([
      'en:tomato',
      'en:sunflower-oil',
      'en:sugar',
      'en:onion',
      'es:sal marina fina',
    ]);
    expect(breakdown?.[0]).toEqual({
      position: 0,
      parentPosition: null,
      depth: 0,
      offId: 'en:tomato',
      text: 'Tomate',
      percentEstimate: 80,
      inTaxonomy: true,
    });
  });

  it('keeps sub-ingredients under their ingredient', async () => {
    const result = await client(() =>
      respond(200, fixture('product-breakdown-nested.json')),
    ).lookup(NESTED);
    const breakdown = result.kind === 'found' ? result.product.breakdown : undefined;
    expect(breakdown?.filter((part) => part.parentPosition === 1).map((part) => part.text)).toEqual(
      ['cacao', 'azúcar', 'emulsionante'],
    );
  });

  it('says "no breakdown" (null) for an empty list, keeping the ingredients text', async () => {
    const result = await client(() => respond(200, fixture('product-breakdown-empty.json'))).lookup(
      EMPTY,
    );
    expect(result).toMatchObject({
      kind: 'found',
      product: { ingredientsText: 'Agua, verduras', breakdown: null },
    });
  });
});

describe('timeout and retries (FR-019, FR-020)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('gives up after 10 seconds and does not retry', async () => {
    const fetch = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const pending = client(fetch).lookup(FULL);

    await jest.advanceTimersByTimeAsync(9_999);
    let settled = false;
    void pending.then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);

    await jest.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toEqual({ kind: 'failed', reason: 'timeout' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not retry after a failure', async () => {
    const fetch = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>(() => respond(503, ''));
    await client(fetch).lookup(FULL);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
