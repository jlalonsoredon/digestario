import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { DomainError } from '@/domain/errors';
import type { OffIngredientPart } from '@/domain/off-ingredients';
import type { OffProduct } from '@/domain/off-product';
import type { RecipeInput } from '@/domain/recipe';
import { errorText, t } from '@/i18n';
import type { BreakdownResult } from '@/services/ensure-breakdown';
import type { IngredientSuggestion } from '@/storage/repositories/ingredient-repository';
import type { Recipe } from '@/storage/repositories/recipe-repository';

import { RecipeFormScreen } from './form';

// Fictitious recipes (CLAUDE.md rule 7).
function setup(overrides: Partial<Parameters<typeof RecipeFormScreen>[0]> = {}) {
  // The mocks keep their jest types; `overrides` replaces some of them in the rendering only.
  const mocks = {
    searchIngredients: jest.fn(async (): Promise<IngredientSuggestion[]> => []),
    save: jest.fn(async (_input: RecipeInput) => undefined),
    onSaved: jest.fn(),
    onCancel: jest.fn(),
  };
  return { props: mocks, rendering: render(<RecipeFormScreen {...mocks} {...overrides} />) };
}

const nameField = () => screen.getByLabelText(t('recipe.name'));
const ingredientField = (number: number) =>
  screen.getByLabelText(t('recipe.ingredientName', { number }));
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

async function fillLentils() {
  await fireEvent.changeText(nameField(), 'Lentejas de prueba');
  await fireEvent.changeText(ingredientField(1), 'Lentejas');
  await fireEvent.changeText(
    screen.getByLabelText(t('recipe.quantity', { name: 'Lentejas' })),
    '200',
  );
  await press(t('recipe.addIngredient'));
  await fireEvent.changeText(ingredientField(2), 'Cebolla');
  await fireEvent.changeText(screen.getByLabelText(t('recipe.quantity', { name: 'Cebolla' })), '1');
  await fireEvent.press(screen.getAllByRole('radio', { name: t('unit.unit') })[1]!);
  await press(t('recipe.addIngredient'));
  await fireEvent.changeText(ingredientField(3), 'Ajo');
}

describe('RecipeFormScreen · new recipe (US1.2, US1.4, US1.5)', () => {
  it('saves the name, the ingredients in order with optional amounts, the weight and notes', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fillLentils();
    await fireEvent.changeText(screen.getByLabelText(t('recipe.finalWeight')), '900');
    await fireEvent.changeText(screen.getByLabelText(t('recipe.notes')), 'Notas ficticias');
    await press(t('recipe.save'));

    expect(props.save).toHaveBeenCalledWith({
      name: 'Lentejas de prueba',
      ingredients: [
        { ingredient: { kind: 'new', name: 'Lentejas' }, amount: { quantity: 200, unit: 'g' } },
        { ingredient: { kind: 'new', name: 'Cebolla' }, amount: { quantity: 1, unit: 'unit' } },
        { ingredient: { kind: 'new', name: 'Ajo' }, amount: null },
      ],
      finalWeightG: 900,
      notes: 'Notas ficticias',
    });
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it('uses a catalog ingredient picked from the suggestions (US1.3, FR-008)', async () => {
    const found: IngredientSuggestion[] = [{ kind: 'ingredient', id: 'ing-7', name: 'Cebolla' }];
    const { props, rendering } = setup({ searchIngredients: jest.fn(async () => found) });
    await rendering;
    await fireEvent.changeText(nameField(), 'Sopa de prueba');
    await fireEvent.changeText(ingredientField(1), 'ceb');
    await fireEvent.press(await screen.findByRole('button', { name: 'Cebolla' }));
    await press(t('recipe.save'));

    expect(props.save.mock.calls[0]![0].ingredients).toEqual([
      { ingredient: { kind: 'existing', id: 'ing-7' }, amount: null },
    ]);
  });

  it('a food from the history becomes a new ingredient with that name', async () => {
    const found: IngredientSuggestion[] = [{ kind: 'food', name: 'Cebolleta' }];
    const { props, rendering } = setup({ searchIngredients: jest.fn(async () => found) });
    await rendering;
    await fireEvent.changeText(nameField(), 'Sopa de prueba');
    await fireEvent.changeText(ingredientField(1), 'ceb');
    await fireEvent.press(await screen.findByRole('button', { name: 'Cebolleta' }));
    await press(t('recipe.save'));

    expect(props.save.mock.calls[0]![0].ingredients).toEqual([
      { ingredient: { kind: 'new', name: 'Cebolleta' }, amount: null },
    ]);
  });

  it('typing over a picked catalog ingredient makes it a new one again', async () => {
    const found: IngredientSuggestion[] = [{ kind: 'ingredient', id: 'ing-7', name: 'Cebolla' }];
    const { props, rendering } = setup({ searchIngredients: jest.fn(async () => found) });
    await rendering;
    await fireEvent.changeText(nameField(), 'Sopa de prueba');
    await fireEvent.changeText(ingredientField(1), 'ceb');
    await fireEvent.press(await screen.findByRole('button', { name: 'Cebolla' }));
    await fireEvent.changeText(ingredientField(1), 'Cebolla roja');
    await press(t('recipe.save'));

    expect(props.save.mock.calls[0]![0].ingredients).toEqual([
      { ingredient: { kind: 'new', name: 'Cebolla roja' }, amount: null },
    ]);
  });
});

describe('RecipeFormScreen · order (US1.6, research R9)', () => {
  it('saves the remaining ingredients in the order they were added', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fillLentils();
    await press(t('recipe.removeIngredient', { name: 'Cebolla' }));
    await press(t('recipe.save'));

    expect(
      props.save.mock.calls[0]![0].ingredients.map((line) =>
        line.ingredient.kind === 'new' ? line.ingredient.name : line.ingredient.id,
      ),
    ).toEqual(['Lentejas', 'Ajo']);
  });

  it('offers no way to reorder the ingredients', async () => {
    await setup().rendering;
    await fillLentils();
    expect(screen.queryByRole('button', { name: /^(subir|bajar) /i })).toBeNull();
  });
});

describe('RecipeFormScreen · what is missing (US1.7, US1.8, research R11)', () => {
  it('without a name it says so and does not save', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.changeText(ingredientField(1), 'Ajo');
    await press(t('recipe.save'));
    expect(screen.getByRole('alert')).toHaveTextContent(errorText('recipe.nameEmpty'));
    expect(props.save).not.toHaveBeenCalled();
  });

  it('without ingredients it says so and does not save; empty rows do not count', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.changeText(nameField(), 'Sopa de prueba');
    await press(t('recipe.addIngredient'));
    await press(t('recipe.save'));
    expect(screen.getByRole('alert')).toHaveTextContent(errorText('recipe.noIngredients'));
    expect(props.save).not.toHaveBeenCalled();
  });

  it('rejects a quantity that is not a positive number', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.changeText(nameField(), 'Sopa de prueba');
    await fireEvent.changeText(ingredientField(1), 'Ajo');
    await fireEvent.changeText(screen.getByLabelText(t('recipe.quantity', { name: 'Ajo' })), '0');
    await press(t('recipe.save'));
    expect(screen.getByRole('alert')).toHaveTextContent(errorText('recipe.quantityInvalid'));
    expect(props.save).not.toHaveBeenCalled();
  });

  it('rejects a final weight that is not a positive number', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.changeText(nameField(), 'Sopa de prueba');
    await fireEvent.changeText(ingredientField(1), 'Ajo');
    await fireEvent.changeText(screen.getByLabelText(t('recipe.finalWeight')), 'mucho');
    await press(t('recipe.save'));
    expect(screen.getByRole('alert')).toHaveTextContent(errorText('recipe.finalWeightInvalid'));
    expect(props.save).not.toHaveBeenCalled();
  });

  it('shows that the name is taken and keeps what was typed', async () => {
    const save = jest.fn(async () => {
      throw new DomainError('recipe.nameTaken');
    });
    const { props, rendering } = setup({ save });
    await rendering;
    await fireEvent.changeText(nameField(), 'lentejas  de PRUEBA');
    await fireEvent.changeText(ingredientField(1), 'Ajo');
    await press(t('recipe.save'));
    expect(await screen.findByRole('alert')).toHaveTextContent(errorText('recipe.nameTaken'));
    expect(props.onSaved).not.toHaveBeenCalled();
    expect(nameField().props.value).toBe('lentejas  de PRUEBA');
  });

  it('cancels without saving', async () => {
    const { props, rendering } = setup();
    await rendering;
    await press(t('recipe.cancel'));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.save).not.toHaveBeenCalled();
  });
});

describe('RecipeFormScreen · editing', () => {
  const initial: Recipe = {
    id: 'r1',
    name: 'Lentejas de prueba',
    finalWeightG: 900,
    notes: 'Notas ficticias',
    archived: false,
    ingredients: [
      {
        ingredientId: 'ing-1',
        name: 'Lentejas',
        barcode: null,
        amount: { quantity: 200, unit: 'g' },
        archived: false,
      },
      { ingredientId: 'ing-2', name: 'Ajo', barcode: null, amount: null, archived: false },
    ],
  };

  it('starts from the saved recipe and saves the same ingredients as catalog ones', async () => {
    const { props, rendering } = setup({ initial });
    await rendering;
    expect(screen.getByRole('header', { name: t('recipe.editTitle') })).toBeOnTheScreen();
    expect(nameField().props.value).toBe('Lentejas de prueba');
    expect(screen.getByLabelText(t('recipe.finalWeight')).props.value).toBe('900');
    expect(screen.getByLabelText(t('recipe.quantity', { name: 'Lentejas' })).props.value).toBe(
      '200',
    );
    await press(t('recipe.save'));

    expect(props.save).toHaveBeenCalledWith({
      name: 'Lentejas de prueba',
      ingredients: [
        { ingredient: { kind: 'existing', id: 'ing-1' }, amount: { quantity: 200, unit: 'g' } },
        { ingredient: { kind: 'existing', id: 'ing-2' }, amount: null },
      ],
      finalWeightG: 900,
      notes: 'Notas ficticias',
    });
  });

  it('shows a decimal quantity with a comma', async () => {
    const withDecimal: Recipe = {
      ...initial,
      ingredients: [{ ...initial.ingredients[0]!, amount: { quantity: 1.5, unit: 'g' } }],
    };
    await setup({ initial: withDecimal }).rendering;
    expect(screen.getByLabelText(t('recipe.quantity', { name: 'Lentejas' })).props.value).toBe(
      '1,5',
    );
  });
});

describe('RecipeFormScreen · opened from a meal (spec 3, FR-020)', () => {
  const initial: Recipe = {
    id: 'r1',
    name: 'Lentejas de prueba',
    finalWeightG: null,
    notes: null,
    archived: false,
    ingredients: [
      { ingredientId: 'ing-2', name: 'Ajo', barcode: null, amount: null, archived: false },
    ],
  };

  it('warns that editing the recipe does not change that meal', async () => {
    await setup({ initial, fromMeal: true }).rendering;
    expect(screen.getByText(t('recipe.fromMealNotice'))).toBeOnTheScreen();
  });

  it('says nothing about meals when opened from the recipe list', async () => {
    await setup({ initial }).rendering;
    expect(screen.queryByText(t('recipe.fromMealNotice'))).toBeNull();
  });
});

describe('RecipeFormScreen · scanned products (spec 3, US4.1-US4.6, FR-026, FR-027)', () => {
  const CODE = '2000000000053';
  const PRODUCT: OffProduct = {
    barcode: CODE,
    productName: 'Tomate frito de prueba',
    productNameEs: null,
    brands: null,
    quantity: null,
    ingredientsText: 'Tomate, aceite',
    allergens: [],
    traces: null,
    fetchedAtUtc: 0,
  };
  const PARTS: OffIngredientPart[] = [
    {
      position: 0,
      parentPosition: null,
      depth: 0,
      offId: 'en:tomato',
      text: 'Tomate',
      percentEstimate: 90,
      inTaxonomy: true,
    },
  ];

  function scanSetup(results: BreakdownResult[], overrides = {}) {
    const ensureBreakdown = jest.fn(async (_code: string, _options?: { force?: boolean }) => {
      const next = results.shift();
      if (next === undefined) throw new Error('unexpected lookup');
      return next;
    });
    const scanBarcode = jest.fn(async () => ({ code: CODE, name: 'Mi tomate frito' }));
    return {
      ...setup({ ensureBreakdown, scanBarcode, ...overrides }),
      ensureBreakdown,
      scanBarcode,
    };
  }

  async function scanFirstRow() {
    await fireEvent.changeText(nameField(), 'Guiso de prueba');
    await press(t('recipe.scan', { number: 1 }));
  }

  it('scans into an ingredient with the code and the panel name, and shows its breakdown', async () => {
    const { props, rendering, ensureBreakdown } = scanSetup([
      { status: 'available', product: PRODUCT, parts: PARTS },
    ]);
    await rendering;
    await scanFirstRow();
    expect(ingredientField(1).props.value).toBe('Mi tomate frito');
    expect(ensureBreakdown).toHaveBeenCalledWith(CODE, undefined);
    expect(
      await screen.findByLabelText(
        t('breakdown.partWithPercent', { name: 'Tomate', percent: '90' }),
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText(t('product.attribution'))).toBeOnTheScreen();

    await press(t('recipe.save'));
    expect(props.save.mock.calls[0]![0].ingredients).toEqual([
      { ingredient: { kind: 'new', name: 'Mi tomate frito', barcode: CODE }, amount: null },
    ]);
  });

  it('a product Open Food Facts gives no breakdown for says so, with its text, never "no ingredients"', async () => {
    const { rendering } = scanSetup([{ status: 'available', product: PRODUCT, parts: null }]);
    await rendering;
    await scanFirstRow();
    expect(await screen.findByText(t('breakdown.unavailable'))).toBeOnTheScreen();
    expect(screen.getByText('Tomate, aceite')).toBeOnTheScreen();
    expect(screen.queryByText(/sin ingredientes/i)).toBeNull();
    expect(screen.queryByRole('button', { name: t('breakdown.requery') })).toBeNull();
  });

  it('with lookups off there is no breakdown and no way to look it up from here (US4.4)', async () => {
    const { rendering } = scanSetup([{ status: 'unavailable', product: PRODUCT }]);
    await rendering;
    await scanFirstRow();
    expect(await screen.findByText(t('breakdown.unavailable'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('breakdown.requery') })).toBeNull();
  });

  it('a failed lookup keeps the ingredient and offers "Volver a consultar", only on demand (US4.5)', async () => {
    const { props, rendering, ensureBreakdown } = scanSetup([
      { status: 'failed', product: PRODUCT, reason: 'network' },
      { status: 'available', product: PRODUCT, parts: PARTS },
    ]);
    await rendering;
    await scanFirstRow();
    const requery = await screen.findByRole('button', { name: t('breakdown.requery') });
    expect(ensureBreakdown).toHaveBeenCalledTimes(1); // no automatic retries

    await fireEvent.press(requery);
    expect(ensureBreakdown).toHaveBeenLastCalledWith(CODE, { force: true });
    expect(
      await screen.findByLabelText(
        t('breakdown.partWithPercent', { name: 'Tomate', percent: '90' }),
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('breakdown.requery') })).toBeNull();

    await press(t('recipe.save'));
    expect(props.save).toHaveBeenCalledTimes(1);
  });

  it('a product whose lookup failed in the scanner can be looked up from the recipe (FR-027, R3)', async () => {
    const { rendering, ensureBreakdown } = scanSetup(
      [{ status: 'missing' }, { status: 'available', product: PRODUCT, parts: PARTS }],
      { scanBarcode: jest.fn(async () => ({ code: CODE, name: null })) },
    );
    await rendering;
    await scanFirstRow();
    expect(await screen.findByText(t('breakdown.unavailable'))).toBeOnTheScreen();
    expect(ensureBreakdown).toHaveBeenCalledTimes(1); // nothing by itself

    await press(t('breakdown.requery'));
    expect(ensureBreakdown).toHaveBeenLastCalledWith(CODE, { force: true });
    expect(
      await screen.findByLabelText(
        t('breakdown.partWithPercent', { name: 'Tomate', percent: '90' }),
      ),
    ).toBeOnTheScreen();
  });

  it('a code Open Food Facts does not know says so, with no "Volver a consultar"', async () => {
    const { rendering } = scanSetup(
      [{ status: 'missing' }, { status: 'failed', product: null, reason: 'not_found' }],
      { scanBarcode: jest.fn(async () => ({ code: CODE, name: null })) },
    );
    await rendering;
    await scanFirstRow();
    await press(t('breakdown.requery'));
    expect(await screen.findByText(t('product.refreshNotFound'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('breakdown.requery') })).toBeNull();
  });

  it('"Añadir sin nombre" keeps what was typed in the ingredient', async () => {
    const { props, rendering } = scanSetup([{ status: 'missing' }], {
      scanBarcode: jest.fn(async () => ({ code: CODE, name: null })),
    });
    await rendering;
    await fireEvent.changeText(nameField(), 'Guiso de prueba');
    await fireEvent.changeText(ingredientField(1), 'Tomate de bote');
    await press(t('recipe.scan', { number: 1 }));
    await press(t('recipe.save'));
    expect(props.save.mock.calls[0]![0].ingredients).toEqual([
      { ingredient: { kind: 'new', name: 'Tomate de bote', barcode: CODE }, amount: null },
    ]);
  });

  it('a late answer for a row that was removed changes nothing', async () => {
    let finish: (result: BreakdownResult) => void = () => undefined;
    const ensureBreakdown = jest.fn(
      () => new Promise<BreakdownResult>((resolve) => (finish = resolve)),
    );
    const { rendering } = setup({
      ensureBreakdown,
      scanBarcode: jest.fn(async () => ({ code: CODE, name: 'Mi tomate frito' })),
    });
    await rendering;
    await fireEvent.changeText(nameField(), 'Guiso de prueba');
    await press(t('recipe.addIngredient'));
    await press(t('recipe.scan', { number: 1 }));
    await press(t('recipe.removeIngredient', { name: 'Mi tomate frito' }));
    await act(async () => finish({ status: 'available', product: PRODUCT, parts: PARTS }));
    expect(screen.queryByText(t('product.attribution'))).toBeNull();
    expect(screen.queryByDisplayValue('Mi tomate frito')).toBeNull();
  });

  it('typing over a scanned ingredient keeps its code: the text is my name for it (Edge Cases)', async () => {
    const { props, rendering } = scanSetup([
      { status: 'available', product: PRODUCT, parts: PARTS },
    ]);
    await rendering;
    await scanFirstRow();
    await fireEvent.changeText(ingredientField(1), 'Tomate casero');
    expect(screen.getByText(t('product.attribution'))).toBeOnTheScreen();
    await press(t('recipe.save'));
    expect(props.save.mock.calls[0]![0].ingredients).toEqual([
      { ingredient: { kind: 'new', name: 'Tomate casero', barcode: CODE }, amount: null },
    ]);
  });

  it('after "Añadir sin nombre", naming the product keeps its code', async () => {
    const { props, rendering } = scanSetup([{ status: 'missing' }], {
      scanBarcode: jest.fn(async () => ({ code: CODE, name: null })),
    });
    await rendering;
    await scanFirstRow();
    await fireEvent.changeText(ingredientField(1), 'Mayonesa de prueba');
    expect(screen.getByRole('button', { name: t('breakdown.requery') })).toBeOnTheScreen();
    await press(t('recipe.save'));
    expect(props.save.mock.calls[0]![0].ingredients).toEqual([
      { ingredient: { kind: 'new', name: 'Mayonesa de prueba', barcode: CODE }, amount: null },
    ]);
  });

  it('picking a suggestion over a scanned ingredient replaces it', async () => {
    const { props, rendering } = scanSetup(
      [{ status: 'available', product: PRODUCT, parts: PARTS }],
      {
        searchIngredients: jest.fn(async () => [{ kind: 'food' as const, name: 'Tomate casero' }]),
      },
    );
    await rendering;
    await scanFirstRow();
    await fireEvent.changeText(ingredientField(1), 'Tomate c');
    await fireEvent.press(await screen.findByText('Tomate casero'));
    expect(screen.queryByText(t('product.attribution'))).toBeNull();
    await press(t('recipe.save'));
    expect(props.save.mock.calls[0]![0].ingredients).toEqual([
      { ingredient: { kind: 'new', name: 'Tomate casero' }, amount: null },
    ]);
  });

  it('without a scanner there is no "Escanear"', async () => {
    await setup().rendering;
    expect(screen.queryByRole('button', { name: t('recipe.scan', { number: 1 }) })).toBeNull();
  });
});

describe('RecipeFormScreen · editing a recipe with a product without saved data (FR-027, R3)', () => {
  it('offers "Volver a consultar" without connecting by itself', async () => {
    const CODE = '2000000000060';
    const ensureBreakdown = jest.fn(async (): Promise<BreakdownResult> => ({ status: 'missing' }));
    const initial: Recipe = {
      id: 'r1',
      name: 'Guiso de prueba',
      finalWeightG: null,
      notes: null,
      archived: false,
      ingredients: [
        { ingredientId: 'ing-1', name: 'Salsa', barcode: CODE, amount: null, archived: false },
      ],
    };
    await setup({ initial, ensureBreakdown }).rendering;
    expect(await screen.findByRole('button', { name: t('breakdown.requery') })).toBeOnTheScreen();
    expect(ensureBreakdown).toHaveBeenCalledTimes(1);
    expect(ensureBreakdown).toHaveBeenCalledWith(CODE, { offline: true });
  });
});

describe('RecipeFormScreen · editing a recipe with a product', () => {
  it('shows the saved breakdown without connecting', async () => {
    const CODE = '2000000000053';
    const ensureBreakdown = jest.fn(async (): Promise<BreakdownResult> => ({
      status: 'unavailable',
      product: {
        barcode: CODE,
        productName: null,
        productNameEs: null,
        brands: null,
        quantity: null,
        ingredientsText: 'Tomate',
        allergens: null,
        traces: null,
        fetchedAtUtc: 0,
      },
    }));
    const initial: Recipe = {
      id: 'r1',
      name: 'Guiso de prueba',
      finalWeightG: null,
      notes: null,
      archived: false,
      ingredients: [
        {
          ingredientId: 'ing-1',
          name: 'Tomate frito',
          barcode: CODE,
          amount: null,
          archived: false,
        },
      ],
    };
    await setup({ initial, ensureBreakdown }).rendering;
    expect(await screen.findByText(t('breakdown.unavailable'))).toBeOnTheScreen();
    expect(ensureBreakdown).toHaveBeenCalledWith(CODE, { offline: true });
  });
});

describe('RecipeFormScreen · "Desactivar" (US5.1)', () => {
  const initial: Recipe = {
    id: 'r1',
    name: 'Guiso de prueba',
    finalWeightG: null,
    notes: null,
    archived: false,
    ingredients: [
      { ingredientId: 'ing-1', name: 'Garbanzos', barcode: null, amount: null, archived: false },
    ],
  };

  it('a saved recipe can be deactivated, after confirming, and the form closes', async () => {
    const archive = jest.fn(async () => {});
    const onArchived = jest.fn();
    await setup({ initial, archive, onArchived }).rendering;
    await press(t('archive.deactivate', { name: 'Guiso de prueba' }));
    await press(t('archive.confirmDeactivate'));
    await waitFor(() => expect(onArchived).toHaveBeenCalledTimes(1));
    expect(archive).toHaveBeenCalledTimes(1);
  });

  it('a new recipe has nothing to deactivate', async () => {
    await setup({ archive: jest.fn(), onArchived: jest.fn() }).rendering;
    expect(screen.queryByRole('button', { name: /^desactivar/i })).toBeNull();
  });
});

describe('RecipeFormScreen · deactivated ingredients (US6.4)', () => {
  it('marks a deactivated ingredient of the recipe; typing over it drops the mark', async () => {
    const initial: Recipe = {
      id: 'r1',
      name: 'Guiso de prueba',
      finalWeightG: null,
      notes: null,
      archived: false,
      ingredients: [
        { ingredientId: 'ing-1', name: 'Cebolla', barcode: null, amount: null, archived: true },
      ],
    };
    await setup({ initial }).rendering;
    expect(screen.getByText(t('recipe.ingredientArchived'))).toBeOnTheScreen();
    await fireEvent.changeText(ingredientField(1), 'Cebolla morada');
    expect(screen.queryByText(t('recipe.ingredientArchived'))).toBeNull();
  });
});
