import { fireEvent, render, screen } from '@testing-library/react-native';

import type { DishSnapshot } from '@/domain/dish';
import { t } from '@/i18n';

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
});
