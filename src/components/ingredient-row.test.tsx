import { fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';
import type { IngredientSuggestion } from '@/storage/repositories/ingredient-repository';

import { IngredientRow } from './ingredient-row';

// Fictitious ingredients (CLAUDE.md rule 7).
function setup(overrides: Partial<Parameters<typeof IngredientRow>[0]> = {}) {
  const props = {
    index: 0,
    name: 'Cebolla',
    quantity: '',
    unit: 'g' as const,
    onChangeName: jest.fn(),
    onPick: jest.fn(),
    onChangeQuantity: jest.fn(),
    onChangeUnit: jest.fn(),
    onMoveUp: jest.fn(),
    onMoveDown: jest.fn(),
    onRemove: jest.fn(),
    searchSuggestions: jest.fn(async (): Promise<IngredientSuggestion[]> => []),
    ...overrides,
  };
  return { props, rendering: render(<IngredientRow {...props} />) };
}

describe('IngredientRow · name and suggestions (US1.3, FR-008)', () => {
  it('shows the suggestions in the order given: catalog first, then history', async () => {
    const found: IngredientSuggestion[] = [
      { kind: 'ingredient', id: 'i1', name: 'Cebolla' },
      { kind: 'food', name: 'Cebolleta' },
    ];
    const { props, rendering } = setup({ name: '', searchSuggestions: jest.fn(async () => found) });
    await rendering;
    await fireEvent.changeText(
      screen.getByLabelText(t('recipe.ingredientName', { number: 1 })),
      'ceb',
    );
    expect(props.onChangeName).toHaveBeenCalledWith('ceb');
    const options = await screen.findAllByRole('button', { name: /^Ceboll/ });
    expect(options.map((option) => option.props.accessibilityLabel)).toEqual([
      'Cebolla',
      'Cebolleta',
    ]);

    await fireEvent.press(screen.getByRole('button', { name: 'Cebolla' }));
    expect(props.onPick).toHaveBeenCalledWith(found[0]);
    expect(screen.queryByRole('button', { name: 'Cebolleta' })).toBeNull();
  });
});

describe('IngredientRow · amount (US1.4, research R11)', () => {
  it('takes an optional quantity and a unit among g, ml and units', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.changeText(
      screen.getByLabelText(t('recipe.quantity', { name: 'Cebolla' })),
      '1,5',
    );
    expect(props.onChangeQuantity).toHaveBeenCalledWith('1,5');

    expect(screen.getByRole('radio', { name: t('unit.g') })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: t('unit.unit') }));
    expect(props.onChangeUnit).toHaveBeenCalledWith('unit');
    expect(screen.getByRole('radio', { name: t('unit.ml') })).toBeOnTheScreen();
  });
});

describe('IngredientRow · order and removal (US1.6, research R9)', () => {
  it('moves up, moves down and removes with labels that name the ingredient', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(
      screen.getByRole('button', { name: t('recipe.moveUp', { name: 'Cebolla' }) }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: t('recipe.moveDown', { name: 'Cebolla' }) }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: t('recipe.removeIngredient', { name: 'Cebolla' }) }),
    );
    expect(props.onMoveUp).toHaveBeenCalledTimes(1);
    expect(props.onMoveDown).toHaveBeenCalledTimes(1);
    expect(props.onRemove).toHaveBeenCalledTimes(1);
  });

  it('hides moving up for the first row and moving down for the last', async () => {
    await setup({ onMoveUp: undefined, onMoveDown: undefined }).rendering;
    expect(
      screen.queryByRole('button', { name: t('recipe.moveUp', { name: 'Cebolla' }) }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: t('recipe.moveDown', { name: 'Cebolla' }) }),
    ).toBeNull();
  });

  it('names an unnamed row by its number', async () => {
    await setup({ index: 2, name: '' }).rendering;
    expect(
      screen.getByRole('button', { name: t('recipe.removeIngredient', { name: '3' }) }),
    ).toBeOnTheScreen();
  });
});
