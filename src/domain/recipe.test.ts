import { DomainError, type DomainErrorCode } from './errors';
import {
  AMOUNT_MAX,
  canDeleteIngredient,
  canDeleteRecipe,
  parseQuantity,
  reactivationConflict,
  RECIPE_NAME_MAX,
  RECIPE_NOTES_MAX,
  type RecipeInput,
  validateRecipe,
} from './recipe';

function input(overrides: Partial<RecipeInput> = {}): RecipeInput {
  return {
    name: 'Lentejas de prueba',
    ingredients: [
      { ingredient: { kind: 'new', name: 'Lentejas' }, amount: { quantity: 200, unit: 'g' } },
      { ingredient: { kind: 'existing', id: 'ing-1' }, amount: null },
    ],
    finalWeightG: 900,
    notes: '',
    ...overrides,
  };
}

function codeOf(run: () => unknown): DomainErrorCode | null {
  try {
    run();
    return null;
  } catch (error) {
    if (error instanceof DomainError) return error.code;
    throw error;
  }
}

describe('parseQuantity (research R11)', () => {
  it.each([
    ['200', 200],
    ['1,5', 1.5],
    ['0.25', 0.25],
    [' 12 ', 12],
    ['100000', 100000],
  ])('reads %p as %p', (text, value) => {
    expect(parseQuantity(text)).toBe(value);
  });

  it.each(['', '   '])('reads %p as "no amount"', (text) => {
    expect(parseQuantity(text)).toBeNull();
  });

  it.each(['0', '0,0', '-1', 'abc', '1e3', '1,2,3', '100000,5', '100001'])('rejects %p', (text) => {
    expect(codeOf(() => parseQuantity(text))).toBe('recipe.quantityInvalid');
  });
});

describe('validateRecipe (FR-002 to FR-004, data-model.md recipe)', () => {
  it('cleans the name and keeps its normalized key', () => {
    const valid = validateRecipe(input({ name: '  Lentejas   de CASA ' }));
    expect(valid.name).toBe('Lentejas de CASA');
    expect(valid.nameNormalized).toBe('lentejas de casa');
  });

  it('normalizes accents and case like the foods of spec 1', () => {
    expect(validateRecipe(input({ name: 'Arroz CON Pollo Ácido' })).nameNormalized).toBe(
      'arroz con pollo acido',
    );
  });

  it('requires a name of at most 100 characters', () => {
    expect(codeOf(() => validateRecipe(input({ name: '   ' })))).toBe('recipe.nameEmpty');
    expect(RECIPE_NAME_MAX).toBe(100);
    expect(codeOf(() => validateRecipe(input({ name: 'a'.repeat(100) })))).toBeNull();
    expect(codeOf(() => validateRecipe(input({ name: 'a'.repeat(101) })))).toBe(
      'recipe.nameTooLong',
    );
  });

  it('requires at least one ingredient', () => {
    expect(codeOf(() => validateRecipe(input({ ingredients: [] })))).toBe('recipe.noIngredients');
  });

  it('keeps the ingredients in the given order, allowing the same one twice', () => {
    const valid = validateRecipe(
      input({
        ingredients: [
          { ingredient: { kind: 'existing', id: 'ing-2' }, amount: null },
          { ingredient: { kind: 'existing', id: 'ing-1' }, amount: { quantity: 1, unit: 'unit' } },
          { ingredient: { kind: 'existing', id: 'ing-2' }, amount: { quantity: 5, unit: 'ml' } },
        ],
      }),
    );
    expect(valid.ingredients).toEqual([
      { ingredient: { kind: 'existing', id: 'ing-2' }, amount: null },
      { ingredient: { kind: 'existing', id: 'ing-1' }, amount: { quantity: 1, unit: 'unit' } },
      { ingredient: { kind: 'existing', id: 'ing-2' }, amount: { quantity: 5, unit: 'ml' } },
    ]);
  });

  it('cleans and normalizes the name of a new ingredient', () => {
    const valid = validateRecipe(
      input({
        ingredients: [{ ingredient: { kind: 'new', name: '  Cebolla   Morada ' }, amount: null }],
      }),
    );
    expect(valid.ingredients[0]?.ingredient).toEqual({
      kind: 'new',
      name: 'Cebolla Morada',
      nameNormalized: 'cebolla morada',
    });
  });

  it('rejects a new ingredient without name or with a name over 100 characters', () => {
    const named = (name: string) =>
      validateRecipe(input({ ingredients: [{ ingredient: { kind: 'new', name }, amount: null }] }));
    expect(codeOf(() => named(' '))).toBe('recipe.ingredientNameEmpty');
    expect(codeOf(() => named('a'.repeat(101)))).toBe('recipe.ingredientNameTooLong');
  });

  it('keeps the barcode of a scanned ingredient and rejects an invalid one', () => {
    const scanned = (barcode: string) =>
      validateRecipe(
        input({
          ingredients: [
            { ingredient: { kind: 'new', name: 'Tomate frito', barcode }, amount: null },
          ],
        }),
      );
    expect(scanned('2000000000053').ingredients[0]?.ingredient).toEqual({
      kind: 'new',
      name: 'Tomate frito',
      nameNormalized: 'tomate frito',
      barcode: '2000000000053',
    });
    expect(codeOf(() => scanned('2000000000054'))).toBe('barcode.invalid');
  });

  it('accepts amounts in g, ml or units between 0 and 100 000 (data-model.md recipe_ingredient.quantity, recipe_ingredient.unit)', () => {
    const withAmount = (quantity: number, unit: string) =>
      validateRecipe(
        input({
          ingredients: [
            {
              ingredient: { kind: 'existing', id: 'ing-1' },
              amount: { quantity, unit } as RecipeInput['ingredients'][number]['amount'],
            },
          ],
        }),
      );
    expect(AMOUNT_MAX).toBe(100_000);
    expect(codeOf(() => withAmount(0.5, 'g'))).toBeNull();
    expect(codeOf(() => withAmount(100_000, 'ml'))).toBeNull();
    expect(codeOf(() => withAmount(3, 'unit'))).toBeNull();
    expect(codeOf(() => withAmount(0, 'g'))).toBe('recipe.quantityInvalid');
    expect(codeOf(() => withAmount(-2, 'g'))).toBe('recipe.quantityInvalid');
    expect(codeOf(() => withAmount(100_001, 'g'))).toBe('recipe.quantityInvalid');
    expect(codeOf(() => withAmount(Number.NaN, 'g'))).toBe('recipe.quantityInvalid');
    expect(codeOf(() => withAmount(2, 'kg'))).toBe('recipe.quantityInvalid');
  });

  it('accepts an optional final weight in grams (data-model.md recipe.final_weight_g)', () => {
    expect(validateRecipe(input({ finalWeightG: null })).finalWeightG).toBeNull();
    expect(validateRecipe(input({ finalWeightG: 1250.5 })).finalWeightG).toBe(1250.5);
    for (const wrong of [0, -1, 100_001, Number.POSITIVE_INFINITY]) {
      expect(codeOf(() => validateRecipe(input({ finalWeightG: wrong })))).toBe(
        'recipe.finalWeightInvalid',
      );
    }
  });

  it('keeps notes up to 1000 characters and turns empty notes into null (data-model.md recipe.notes)', () => {
    expect(RECIPE_NOTES_MAX).toBe(1000);
    expect(validateRecipe(input({ notes: '   ' })).notes).toBeNull();
    expect(validateRecipe(input({ notes: ' Con caldo ' })).notes).toBe('Con caldo');
    expect(codeOf(() => validateRecipe(input({ notes: 'a'.repeat(1000) })))).toBeNull();
    expect(codeOf(() => validateRecipe(input({ notes: 'a'.repeat(1001) })))).toBe(
      'recipe.notesTooLong',
    );
  });
});

describe('deactivated items (FR-011 to FR-013, data-model.md recipe.archived_at_utc, ingredient.archived_at_utc)', () => {
  it('deletes a recipe for good only when it is deactivated and no meal uses it', () => {
    expect(canDeleteRecipe({ archived: true, meals: 0 })).toBe(true);
    expect(canDeleteRecipe({ archived: true, meals: 1 })).toBe(false);
    expect(canDeleteRecipe({ archived: false, meals: 0 })).toBe(false);
  });

  it('deletes an ingredient for good only when deactivated and unused by recipes and meals', () => {
    expect(canDeleteIngredient({ archived: true, recipes: 0, meals: 0 })).toBe(true);
    expect(canDeleteIngredient({ archived: true, recipes: 1, meals: 0 })).toBe(false);
    expect(canDeleteIngredient({ archived: true, recipes: 0, meals: 2 })).toBe(false);
    expect(canDeleteIngredient({ archived: false, recipes: 0, meals: 0 })).toBe(false);
  });

  it('detects that a name is already used by an active item, ignoring case and accents', () => {
    const active = ['lentejas de casa', 'arroz con pollo'];
    expect(reactivationConflict('Lentejas  de CASA', active)).toBe(true);
    expect(reactivationConflict('Arroz con pollo', active)).toBe(true);
    expect(reactivationConflict('Lentejas viudas', active)).toBe(false);
  });
});
