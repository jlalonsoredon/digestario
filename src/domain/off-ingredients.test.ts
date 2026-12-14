import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  OFF_BREAKDOWN_MAX_DEPTH,
  OFF_BREAKDOWN_MAX_PARTS,
  parseOffIngredients,
} from './off-ingredients';

const FIXTURES = path.join(__dirname, '../../test/fixtures/off');

/** `product.ingredients` of a fixture, as Open Food Facts sends it. */
function ingredientsOf(name: string): unknown {
  const json = JSON.parse(readFileSync(path.join(FIXTURES, name), 'utf8')) as {
    product: { ingredients?: unknown };
  };
  return json.product.ingredients;
}

describe('parseOffIngredients (research R1, R2, contracts/off-client.md)', () => {
  it('flattens a flat list in order, with percentages and taxonomy flags', () => {
    expect(parseOffIngredients(ingredientsOf('product-breakdown-flat.json'))).toEqual([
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
        offId: 'en:sunflower-oil',
        text: 'aceite de girasol',
        percentEstimate: 10,
        inTaxonomy: true,
      },
      {
        position: 2,
        parentPosition: null,
        depth: 0,
        offId: 'en:sugar',
        text: 'azúcar',
        percentEstimate: 5,
        inTaxonomy: true,
      },
      {
        position: 3,
        parentPosition: null,
        depth: 0,
        offId: 'en:onion',
        text: 'cebolla',
        percentEstimate: 3,
        inTaxonomy: true,
      },
      {
        position: 4,
        parentPosition: null,
        depth: 0,
        offId: 'es:sal marina fina',
        text: 'sal',
        percentEstimate: 2,
        inTaxonomy: false,
      },
    ]);
  });

  it('puts sub-ingredients after their ingredient, in preorder, pointing to it', () => {
    const parts = parseOffIngredients(ingredientsOf('product-breakdown-nested.json'));
    expect(parts?.map((p) => [p.position, p.parentPosition, p.depth, p.text])).toEqual([
      [0, null, 0, 'Harina de trigo'],
      [1, null, 0, 'chocolate'],
      [2, 1, 1, 'cacao'],
      [3, 1, 1, 'azúcar'],
      [4, 1, 1, 'emulsionante'],
      [5, 4, 2, 'lecitina de soja'],
      [6, null, 0, 'mantequilla'],
    ]);
  });

  it('gives no breakdown for an empty list or a missing field', () => {
    expect(parseOffIngredients(ingredientsOf('product-breakdown-empty.json'))).toBeNull();
    expect(parseOffIngredients(ingredientsOf('product-full.json'))).toBeNull();
    expect(parseOffIngredients(undefined)).toBeNull();
    expect(parseOffIngredients('tomate, sal')).toBeNull();
    expect(parseOffIngredients({ id: 'en:tomato' })).toBeNull();
  });

  it('drops elements without id and text (with their children) and odd values', () => {
    expect(parseOffIngredients(ingredientsOf('product-breakdown-anomalous.json'))).toEqual([
      {
        position: 0,
        parentPosition: null,
        depth: 0,
        offId: 'en:rice',
        text: 'arroz',
        percentEstimate: null,
        inTaxonomy: true,
      },
      {
        position: 1,
        parentPosition: null,
        depth: 0,
        offId: 'en:water',
        text: 'agua',
        percentEstimate: null,
        inTaxonomy: true,
      },
      {
        position: 2,
        parentPosition: null,
        depth: 0,
        offId: 'en:pepper',
        text: 'pimienta',
        percentEstimate: 1,
        inTaxonomy: null,
      },
      {
        position: 3,
        parentPosition: null,
        depth: 0,
        offId: 'en:garlic',
        text: null,
        percentEstimate: null,
        inTaxonomy: false,
      },
      {
        position: 4,
        parentPosition: null,
        depth: 0,
        offId: null,
        text: 'perejil',
        percentEstimate: null,
        inTaxonomy: false,
      },
    ]);
  });

  it('gives no breakdown when every element is dropped', () => {
    expect(parseOffIngredients([{ is_in_taxonomy: 1 }, 'texto', null])).toBeNull();
  });

  it('keeps at most 5 levels', () => {
    expect(OFF_BREAKDOWN_MAX_DEPTH).toBe(5);
    const parts = parseOffIngredients(ingredientsOf('product-breakdown-deep.json'));
    expect(parts?.map((p) => [p.depth, p.text])).toEqual([
      [0, 'nivel 1'],
      [1, 'nivel 2'],
      [2, 'nivel 3'],
      [3, 'nivel 4'],
      [4, 'nivel 5'],
    ]);
  });

  it('keeps at most 200 elements, the first ones', () => {
    expect(OFF_BREAKDOWN_MAX_PARTS).toBe(200);
    const parts = parseOffIngredients(ingredientsOf('product-breakdown-large.json'));
    expect(parts).toHaveLength(200);
    expect(parts?.[0]).toMatchObject({ position: 0, text: 'ingrediente 1', percentEstimate: null });
    expect(parts?.[199]).toMatchObject({ position: 199, text: 'ingrediente 200' });
  });

  it('trims texts and ignores blank ones', () => {
    expect(
      parseOffIngredients([
        { id: '  en:salt ', text: '  sal ' },
        { id: ' ', text: '' },
      ]),
    ).toEqual([
      {
        position: 0,
        parentPosition: null,
        depth: 0,
        offId: 'en:salt',
        text: 'sal',
        percentEstimate: null,
        inTaxonomy: null,
      },
    ]);
  });
});
