import { fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';

import { RecipeListScreen } from './list';

// Fictitious recipes (CLAUDE.md rule 7).
function setup(recipes: { id: string; name: string }[] = []) {
  const props = {
    loadRecipes: jest.fn(async () => recipes),
    onNew: jest.fn(),
    onOpen: jest.fn(),
    onShowArchived: jest.fn(),
    onShowIngredients: jest.fn(),
  };
  return { props, rendering: render(<RecipeListScreen {...props} />) };
}

describe('RecipeListScreen (US1.1, FR-001, contracts/ui.md)', () => {
  it('says so when there are no recipes', async () => {
    await setup().rendering;
    expect(await screen.findByText(t('recipes.empty'))).toBeOnTheScreen();
  });

  it('shows the recipes in the order given and opens one', async () => {
    const { props, rendering } = setup([
      { id: 'r1', name: 'Arroz de prueba' },
      { id: 'r2', name: 'Lentejas de prueba' },
    ]);
    await rendering;
    const buttons = await screen.findAllByRole('button', { name: /de prueba$/ });
    expect(buttons.map((button) => button.props.accessibilityLabel)).toEqual([
      'Arroz de prueba',
      'Lentejas de prueba',
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Lentejas de prueba' }));
    expect(props.onOpen).toHaveBeenCalledWith('r2');
    expect(screen.queryByText(t('recipes.empty'))).toBeNull();
  });

  it('leads to a new recipe, the deactivated ones and the ingredients', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(screen.getByRole('button', { name: t('recipes.new') }));
    await fireEvent.press(screen.getByRole('button', { name: t('recipes.archived') }));
    await fireEvent.press(screen.getByRole('button', { name: t('recipes.ingredients') }));
    expect(props.onNew).toHaveBeenCalledTimes(1);
    expect(props.onShowArchived).toHaveBeenCalledTimes(1);
    expect(props.onShowIngredients).toHaveBeenCalledTimes(1);
  });

  it('tells when the list cannot be loaded', async () => {
    const props = {
      loadRecipes: jest.fn(async () => {
        throw new Error('fallo de prueba');
      }),
      onNew: jest.fn(),
      onOpen: jest.fn(),
      onShowArchived: jest.fn(),
      onShowIngredients: jest.fn(),
    };
    await render(<RecipeListScreen {...props} />);
    expect(await screen.findByText(t('recipes.loadError'))).toBeOnTheScreen();
  });
});
