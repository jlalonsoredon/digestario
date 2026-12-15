import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';

import { FoodItemInput } from './food-item-input';

function setup(overrides: Partial<Parameters<typeof FoodItemInput>[0]> = {}) {
  const props = {
    index: 1,
    name: '',
    portion: null,
    onChangeName: jest.fn(),
    onChangePortion: jest.fn(),
    searchSuggestions: jest.fn(async (): Promise<string[]> => []),
    onScan: jest.fn(),
    ...overrides,
  };
  return { props, rendering: render(<FoodItemInput {...props} />) };
}

describe('FoodItemInput · scanning (spec 2, FR-001)', () => {
  it('offers "Escanear" for this food', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(screen.getByRole('button', { name: t('mealForm.scan', { number: 2 }) }));
    expect(props.onScan).toHaveBeenCalledTimes(1);
  });

  it('shows nothing about scanning when the form gives no way to scan', async () => {
    await setup({ onScan: undefined }).rendering;
    expect(screen.queryByRole('button', { name: t('mealForm.scan', { number: 2 }) })).toBeNull();
  });
});

describe('FoodItemInput · product sheet (spec 2, FR-027)', () => {
  it('a linked food offers "Ver producto"', async () => {
    const onShowProduct = jest.fn();
    await setup({ onShowProduct }).rendering;
    await fireEvent.press(
      screen.getByRole('button', { name: t('mealForm.showProduct', { number: 2 }) }),
    );
    expect(onShowProduct).toHaveBeenCalledTimes(1);
  });

  it('a food without a code offers no product sheet', async () => {
    await setup().rendering;
    expect(
      screen.queryByRole('button', { name: t('mealForm.showProduct', { number: 2 }) }),
    ).toBeNull();
  });
});

describe('FoodItemInput · recipes (spec 3, US2.1, FR-015)', () => {
  it('marks a recipe suggestion as "Receta" and hands it over when picked', async () => {
    const onPickRecipe = jest.fn();
    const onPickSuggestion = jest.fn();
    const { rendering } = setup({
      name: '',
      onPickRecipe,
      onPickSuggestion,
      searchSuggestions: jest.fn(async () => [
        { kind: 'recipe' as const, id: 'recipe-1', name: 'Lentejas de prueba' },
        { kind: 'food' as const, name: 'Lentejas sueltas' },
        'Lenteja roja',
      ]),
    });
    await rendering;
    await fireEvent.changeText(
      screen.getByLabelText(t('mealForm.foodName', { number: 2 })),
      'lent',
    );

    const recipe = await screen.findByRole('button', {
      name: t('mealForm.recipeSuggestion', { name: 'Lentejas de prueba' }),
    });
    expect(screen.getByText(t('mealForm.recipeMark'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Lentejas sueltas' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Lenteja roja' })).toBeOnTheScreen();

    await fireEvent.press(recipe);
    expect(onPickRecipe).toHaveBeenCalledWith({ id: 'recipe-1', name: 'Lentejas de prueba' });
    expect(onPickSuggestion).not.toHaveBeenCalled();
  });

  it('a recipe suggestion cannot be hidden like a food', async () => {
    const hideSuggestion = jest.fn(async () => undefined);
    const { rendering } = setup({
      name: '',
      hideSuggestion,
      onPickRecipe: jest.fn(),
      searchSuggestions: jest.fn(async () => [
        { kind: 'recipe' as const, id: 'recipe-1', name: 'Lentejas de prueba' },
      ]),
    });
    await rendering;
    await fireEvent.changeText(
      screen.getByLabelText(t('mealForm.foodName', { number: 2 })),
      'lent',
    );
    await fireEvent(
      await screen.findByRole('button', {
        name: t('mealForm.recipeSuggestion', { name: 'Lentejas de prueba' }),
      }),
      'longPress',
    );
    expect(
      screen.queryByRole('button', {
        name: t('mealForm.hideSuggestion', { name: 'Lentejas de prueba' }),
      }),
    ).toBeNull();
  });
});

describe('FoodItemInput · suggestions when leaving the field', () => {
  // Fictitious foods (CLAUDE.md rule 7).
  it('closes the suggestions when leaving the field without picking one', async () => {
    await setup({ searchSuggestions: jest.fn(async () => ['Yogur natural']) }).rendering;
    const field = screen.getByLabelText(t('mealForm.foodName', { number: 2 }));
    await fireEvent.changeText(field, 'Yog');
    expect(await screen.findByRole('button', { name: 'Yogur natural' })).toBeOnTheScreen();

    await fireEvent(field, 'blur');
    expect(screen.queryByRole('button', { name: 'Yogur natural' })).toBeNull();
  });

  it('a search answered after leaving the field shows nothing', async () => {
    let answer: (found: string[]) => void = () => undefined;
    const searchSuggestions = jest.fn(() => new Promise<string[]>((resolve) => (answer = resolve)));
    await setup({ searchSuggestions }).rendering;
    const field = screen.getByLabelText(t('mealForm.foodName', { number: 2 }));
    await fireEvent.changeText(field, 'Yog');
    await fireEvent(field, 'blur');
    await act(async () => answer(['Yogur natural']));
    expect(screen.queryByRole('button', { name: 'Yogur natural' })).toBeNull();
  });
});
