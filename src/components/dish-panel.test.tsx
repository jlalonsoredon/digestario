import { fireEvent, render, screen } from '@testing-library/react-native';

import type { DishSnapshot } from '@/domain/dish';
import { t } from '@/i18n';
import type { IngredientSuggestion } from '@/storage/repositories/ingredient-repository';

import { DishPanel } from './dish-panel';

// Fictitious recipe copy (CLAUDE.md rule 7).
const DISH: DishSnapshot = {
  recipeId: 'recipe-1',
  finalWeightG: 900,
  modified: false,
  ingredients: [
    {
      ingredientId: 'ing-1',
      name: 'Lentejas',
      barcode: null,
      amount: { quantity: 200, unit: 'g' },
      off: null,
    },
    {
      ingredientId: 'ing-2',
      name: 'Cebolla',
      barcode: null,
      amount: { quantity: 1.5, unit: 'unit' },
      off: null,
    },
    { ingredientId: 'ing-3', name: 'Ajo', barcode: null, amount: null, off: null },
  ],
};

describe('DishPanel (spec 3, US2.6, US2.7, FR-018, FR-020)', () => {
  it('unfolds to show the copied ingredients with their amounts', async () => {
    await render(<DishPanel name="Lentejas de prueba" dish={DISH} />);
    const toggle = screen.getByRole('button', {
      name: t('dish.toggle', { name: 'Lentejas de prueba' }),
    });
    expect(toggle).toBeCollapsed();
    expect(screen.queryByText('Lentejas')).toBeNull();

    await fireEvent.press(toggle);
    expect(toggle).toBeExpanded();
    expect(screen.getByText('Lentejas')).toBeOnTheScreen();
    expect(screen.getByText('200 g')).toBeOnTheScreen();
    expect(screen.getByText('1,5 unidades')).toBeOnTheScreen();
    expect(screen.getByText('Ajo')).toBeOnTheScreen();
    expect(screen.getByText(t('dish.finalWeight', { grams: '900' }))).toBeOnTheScreen();
  });

  it('offers "Ver receta" only when the recipe is still active', async () => {
    const onShowRecipe = jest.fn();
    const { rerender } = await render(
      <DishPanel name="Lentejas de prueba" dish={DISH} onShowRecipe={onShowRecipe} />,
    );
    await fireEvent.press(
      screen.getByRole('button', { name: t('dish.toggle', { name: 'Lentejas de prueba' }) }),
    );
    await fireEvent.press(screen.getByRole('button', { name: t('dish.showRecipe') }));
    expect(onShowRecipe).toHaveBeenCalledTimes(1);

    await rerender(<DishPanel name="Lentejas de prueba" dish={DISH} />);
    expect(screen.queryByRole('button', { name: t('dish.showRecipe') })).toBeNull();
  });

  it('says "1 unidad" in singular', async () => {
    const one: DishSnapshot = {
      ...DISH,
      ingredients: [{ ...DISH.ingredients[1]!, amount: { quantity: 1, unit: 'unit' } }],
    };
    await render(<DishPanel name="Lentejas de prueba" dish={one} />);
    await fireEvent.press(
      screen.getByRole('button', { name: t('dish.toggle', { name: 'Lentejas de prueba' }) }),
    );
    expect(screen.getByText('1 unidad')).toBeOnTheScreen();
  });

  it('shows the copied breakdown of a scanned product and opens its sheet (US2.6, FR-021)', async () => {
    const onShowProduct = jest.fn();
    const scanned: DishSnapshot = {
      ...DISH,
      ingredients: [
        {
          ingredientId: 'ing-9',
          name: 'Tomate frito de prueba',
          barcode: '2000000000053',
          amount: null,
          off: {
            ingredientsText: 'Tomate',
            allergens: null,
            traces: null,
            breakdown: [
              {
                position: 0,
                parentPosition: null,
                depth: 0,
                offId: 'en:tomato',
                text: 'Tomate',
                percentEstimate: 90,
                inTaxonomy: true,
              },
            ],
            fetchedAtUtc: 0,
          },
        },
        { ...DISH.ingredients[2]!, barcode: '2000000000060', off: null },
      ],
    };
    await render(<DishPanel name="Guiso de prueba" dish={scanned} onShowProduct={onShowProduct} />);
    await fireEvent.press(
      screen.getByRole('button', { name: t('dish.toggle', { name: 'Guiso de prueba' }) }),
    );
    expect(
      screen.getByLabelText(t('breakdown.partWithPercent', { name: 'Tomate', percent: '90' })),
    ).toBeOnTheScreen();
    expect(screen.getByText(t('product.attribution'))).toBeOnTheScreen();
    // A code without saved data: no breakdown copied.
    expect(screen.getByText(t('breakdown.unavailable'))).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole('button', {
        name: t('dish.showProduct', { name: 'Tomate frito de prueba' }),
      }),
    );
    expect(onShowProduct).toHaveBeenCalledWith('2000000000053');
    // A typed ingredient has no product sheet.
    expect(
      screen.queryByRole('button', { name: t('dish.showProduct', { name: 'Lentejas' }) }),
    ).toBeNull();
  });
});

describe('DishPanel · adjusting the dish in this meal (spec 3, US3, FR-018)', () => {
  function editable(
    dish: DishSnapshot = DISH,
    search = jest.fn(async (_text: string): Promise<IngredientSuggestion[]> => []),
  ) {
    const props = {
      name: 'Lentejas de prueba',
      dish,
      onRemoveIngredient: jest.fn(),
      onAddIngredient: jest.fn(),
      onScanIngredient: jest.fn(),
      searchIngredients: search,
    };
    return { props, rendering: render(<DishPanel {...props} />) };
  }
  const unfold = () =>
    fireEvent.press(
      screen.getByRole('button', { name: t('dish.toggle', { name: 'Lentejas de prueba' }) }),
    );

  it('removes an ingredient by its position', async () => {
    const { props, rendering } = editable();
    await rendering;
    await unfold();
    await fireEvent.press(
      screen.getByRole('button', { name: t('dish.removeIngredient', { name: 'Cebolla' }) }),
    );
    expect(props.onRemoveIngredient).toHaveBeenCalledWith(1);
  });

  it('with one ingredient left there is nothing to remove (US3.5)', async () => {
    await editable({ ...DISH, ingredients: [DISH.ingredients[0]!] }).rendering;
    await unfold();
    expect(
      screen.queryByRole('button', { name: t('dish.removeIngredient', { name: 'Lentejas' }) }),
    ).toBeNull();
  });

  it('adds a typed ingredient as a new one for the catalog (US3.2)', async () => {
    const { props, rendering } = editable();
    await rendering;
    await unfold();
    await fireEvent.changeText(
      screen.getByLabelText(t('dish.newIngredient', { name: 'Lentejas de prueba' })),
      '  Chorizo de prueba ',
    );
    await fireEvent.press(screen.getByRole('button', { name: t('dish.add') }));
    expect(props.onAddIngredient).toHaveBeenCalledWith({
      ingredientId: null,
      name: 'Chorizo de prueba',
      barcode: null,
      amount: null,
      off: null,
    });
    expect(
      screen.getByLabelText(t('dish.newIngredient', { name: 'Lentejas de prueba' })).props.value,
    ).toBe('');
  });

  it('an empty name adds nothing', async () => {
    const { props, rendering } = editable();
    await rendering;
    await unfold();
    await fireEvent.press(screen.getByRole('button', { name: t('dish.add') }));
    expect(props.onAddIngredient).not.toHaveBeenCalled();
  });

  it('adds a catalog suggestion with its id and code', async () => {
    const search = jest.fn(async (_text: string): Promise<IngredientSuggestion[]> => [
      { kind: 'ingredient' as const, id: 'ing-9', name: 'Chorizo', barcode: '2000000000077' },
    ]);
    const { props, rendering } = editable(DISH, search);
    await rendering;
    await unfold();
    await fireEvent.changeText(
      screen.getByLabelText(t('dish.newIngredient', { name: 'Lentejas de prueba' })),
      'chor',
    );
    await fireEvent.press(await screen.findByRole('button', { name: 'Chorizo' }));
    expect(props.onAddIngredient).toHaveBeenCalledWith({
      ingredientId: 'ing-9',
      name: 'Chorizo',
      barcode: '2000000000077',
      amount: null,
      off: null,
    });
  });

  it('"Escanear" asks for a product for the dish', async () => {
    const { props, rendering } = editable();
    await rendering;
    await unfold();
    await fireEvent.press(
      screen.getByRole('button', { name: t('dish.scan', { name: 'Lentejas de prueba' }) }),
    );
    expect(props.onScanIngredient).toHaveBeenCalledTimes(1);
  });

  it('an adjusted dish says it was modified in this meal (US3.3)', async () => {
    await render(<DishPanel name="Lentejas de prueba" dish={{ ...DISH, modified: true }} />);
    expect(screen.getByText(t('dish.modified'))).toBeOnTheScreen();
  });

  it('without the editing actions it is read only', async () => {
    await render(<DishPanel name="Lentejas de prueba" dish={DISH} />);
    await unfold();
    expect(screen.queryByRole('button', { name: t('dish.add') })).toBeNull();
    expect(screen.queryByText(t('dish.modified'))).toBeNull();
  });
});
