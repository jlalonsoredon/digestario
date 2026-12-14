// The app's only network access (constitution I, spec 2 FR-016, spec 3 FR-024): one Open Food Facts product
// lookup, sending the barcode and the app's identification and nothing else.
import { parseOffIngredients } from '@/domain/off-ingredients';
import type { OffProductData } from '@/domain/off-product';

const BASE_URL = 'https://world.openfoodfacts.org/api/v3/product/';
const FIELDS = [
  'code',
  'product_name',
  'product_name_es',
  'brands',
  'quantity',
  'ingredients_text',
  'ingredients_text_es',
  'allergens_tags',
  'traces_tags',
  // Spec 3 (FR-024): structured ingredient list.
  'ingredients',
].join(',');
const CONTACT = 'https://github.com/jlalonsoredon/digestario';
const TIMEOUT_MS = 10_000;

export type LookupResult =
  | { kind: 'found'; product: OffProductData }
  | { kind: 'not_found' }
  | { kind: 'failed'; reason: 'network' | 'timeout' | 'server' };

/** The part of `fetch` the client uses, so tests can replace it. */
export type FetchLike = (
  url: string,
  init: {
    method: 'GET';
    headers: Record<string, string>;
    credentials: 'omit';
    signal: AbortSignal;
  },
) => Promise<{ status: number; text: () => Promise<string> }>;

export interface OffClient {
  lookup(barcode: string): Promise<LookupResult>;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function tags(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((tag): tag is string => typeof tag === 'string');
}

function toProduct(barcode: string, raw: Record<string, unknown>): OffProductData {
  return {
    barcode,
    productName: text(raw.product_name),
    productNameEs: text(raw.product_name_es),
    brands: text(raw.brands),
    quantity: text(raw.quantity),
    ingredientsText: text(raw.ingredients_text_es) ?? text(raw.ingredients_text),
    allergens: tags(raw.allergens_tags),
    traces: tags(raw.traces_tags),
    breakdown: parseOffIngredients(raw.ingredients),
  };
}

function parseFound(barcode: string, body: string): LookupResult {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return { kind: 'failed', reason: 'server' };
  }
  const product = (json as { product?: unknown } | null)?.product;
  if (typeof product !== 'object' || product === null) {
    return { kind: 'failed', reason: 'server' };
  }
  return { kind: 'found', product: toProduct(barcode, product as Record<string, unknown>) };
}

export function createOffClient(deps: { fetch: FetchLike; appVersion: string }): OffClient {
  const userAgent = `Digestario/${deps.appVersion} (${CONTACT})`;
  return {
    async lookup(barcode) {
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, TIMEOUT_MS);
      try {
        const response = await deps.fetch(`${BASE_URL}${barcode}?fields=${FIELDS}`, {
          method: 'GET',
          headers: { 'User-Agent': userAgent },
          credentials: 'omit',
          signal: controller.signal,
        });
        if (response.status === 404) return { kind: 'not_found' };
        if (response.status !== 200) return { kind: 'failed', reason: 'server' };
        return parseFound(barcode, await response.text());
      } catch {
        return { kind: 'failed', reason: timedOut ? 'timeout' : 'network' };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
