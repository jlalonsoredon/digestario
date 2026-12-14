// Fictitious recipes and ingredients for the spec 3 tests (constitution V): names, amounts and
// barcodes are invented. Barcodes use the GS1 internal prefix 200-299 with a valid check digit
// and match the products in test/fixtures/off/ (see its README).
//
// The shapes follow specs/003-recipes/contracts/storage.md, so they can be passed where the
// domain types (RecipeInput, IngredientRef, Amount) are expected once those exist.

export const FAKE_BARCODES = {
  /** product-breakdown-flat.json: flat breakdown with percentages. */
  flat: '2000000000053',
  /** product-breakdown-nested.json: compound ingredient with sub-ingredients. */
  nested: '2000000000060',
  /** product-breakdown-empty.json: `ingredients: []`. */
  empty: '2000000000077',
  /** product-full.json (spec 2): no `ingredients` field at all. */
  withoutField: '2000000000015',
} as const;

type FakeUnit = 'g' | 'ml' | 'unit';

export interface FakeIngredientLine {
  ingredient: { kind: 'new'; name: string; barcode?: string } | { kind: 'existing'; id: string };
  amount: { quantity: number; unit: FakeUnit } | null;
}

export interface FakeRecipeInput {
  name: string;
  ingredients: FakeIngredientLine[];
  finalWeightG: number | null;
  notes: string;
}

/** A new catalog ingredient typed by hand, with an optional amount. */
export function typedIngredient(
  name: string,
  quantity?: number,
  unit: FakeUnit = 'g',
): FakeIngredientLine {
  return {
    ingredient: { kind: 'new', name },
    amount: quantity === undefined ? null : { quantity, unit },
  };
}

/** A new catalog ingredient filled from a barcode, without amount. */
export function scannedIngredient(name: string, barcode: string): FakeIngredientLine {
  return { ingredient: { kind: 'new', name, barcode }, amount: null };
}

/** An ingredient already in the catalog. */
export function existingIngredient(
  id: string,
  quantity?: number,
  unit: FakeUnit = 'g',
): FakeIngredientLine {
  return {
    ingredient: { kind: 'existing', id },
    amount: quantity === undefined ? null : { quantity, unit },
  };
}

/** "Lentejas de prueba": typed ingredients with and without amounts (spec US1). */
export function lentilsRecipe(overrides: Partial<FakeRecipeInput> = {}): FakeRecipeInput {
  return {
    name: 'Lentejas de prueba',
    ingredients: [
      typedIngredient('Lentejas', 200),
      typedIngredient('Cebolla', 1, 'unit'),
      typedIngredient('Ajo'),
    ],
    finalWeightG: 900,
    notes: 'Notas ficticias',
    ...overrides,
  };
}

/** "Guiso de prueba": a typed ingredient plus a scanned product (spec US4). */
export function stewWithProductRecipe(overrides: Partial<FakeRecipeInput> = {}): FakeRecipeInput {
  return {
    name: 'Guiso de prueba',
    ingredients: [
      typedIngredient('Garbanzos', 250),
      scannedIngredient('Tomate frito de prueba', FAKE_BARCODES.flat),
    ],
    finalWeightG: null,
    notes: '',
    ...overrides,
  };
}
