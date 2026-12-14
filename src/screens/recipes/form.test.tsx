import { fireEvent, render, screen } from '@testing-library/react-native';

import { DomainError } from '@/domain/errors';
import type { RecipeInput } from '@/domain/recipe';
import { errorText, t } from '@/i18n';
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
  it('saves the ingredients in the order left by moving and removing', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fillLentils();
    await press(t('recipe.moveUp', { name: 'Ajo' }));
    await press(t('recipe.removeIngredient', { name: 'Lentejas' }));
    await press(t('recipe.save'));

    expect(
      props.save.mock.calls[0]![0].ingredients.map((line) =>
        line.ingredient.kind === 'new' ? line.ingredient.name : line.ingredient.id,
      ),
    ).toEqual(['Ajo', 'Cebolla']);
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
