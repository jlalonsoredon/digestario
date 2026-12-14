import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { DomainError } from '@/domain/errors';
import { errorText, t } from '@/i18n';

import { IngredientListScreen } from './list';

// Fictitious ingredients (CLAUDE.md rule 7).
function setup(overrides: Partial<Parameters<typeof IngredientListScreen>[0]> = {}) {
  let items = [
    { id: 'i1', name: 'Ajo', recipes: 0 },
    { id: 'i2', name: 'Cebola', recipes: 1 },
    { id: 'i3', name: 'Lentejas', recipes: 3 },
  ];
  const props = {
    loadActive: jest.fn(async () => items),
    rename: jest.fn(async (id: string, name: string) => {
      items = items.map((item) => (item.id === id ? { ...item, name } : item));
    }),
    archive: jest.fn(async (id: string) => {
      items = items.filter((item) => item.id !== id);
    }),
    onShowArchived: jest.fn(),
    ...overrides,
  };
  return { props, rendering: render(<IngredientListScreen {...props} />) };
}

describe('IngredientListScreen (US6.1-US6.4)', () => {
  it('lists the ingredients with how many recipes use them', async () => {
    const { props, rendering } = setup();
    await rendering;
    expect(await screen.findByText('Cebola')).toBeOnTheScreen();
    expect(screen.getByText(t('ingredients.recipesNone'))).toBeOnTheScreen();
    expect(screen.getByText(t('ingredients.recipesOne'))).toBeOnTheScreen();
    expect(screen.getByText(t('ingredients.recipesMany', { count: 3 }))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('ingredients.archived') }));
    expect(props.onShowArchived).toHaveBeenCalledTimes(1);
  });

  it('renames one, saying it changes in the recipes and not in the meals (US6.2)', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(
      await screen.findByRole('button', { name: t('ingredients.rename', { name: 'Cebola' }) }),
    );
    expect(screen.getByText(t('ingredients.renameNotice'))).toBeOnTheScreen();
    await fireEvent.changeText(
      screen.getByLabelText(t('ingredients.newName', { name: 'Cebola' })),
      'Cebolla',
    );
    await fireEvent.press(screen.getByRole('button', { name: t('ingredients.saveName') }));
    expect(props.rename).toHaveBeenCalledWith('i2', 'Cebolla');
    expect(await screen.findByText('Cebolla')).toBeOnTheScreen();
  });

  it('a name in use says so and changes nothing (US6.3)', async () => {
    const rename = jest.fn(async () => {
      throw new DomainError('ingredient.nameTaken');
    });
    await setup({ rename }).rendering;
    await fireEvent.press(
      await screen.findByRole('button', { name: t('ingredients.rename', { name: 'Cebola' }) }),
    );
    await fireEvent.changeText(
      screen.getByLabelText(t('ingredients.newName', { name: 'Cebola' })),
      'Ajo',
    );
    await fireEvent.press(screen.getByRole('button', { name: t('ingredients.saveName') }));
    expect(await screen.findByText(errorText('ingredient.nameTaken'))).toBeOnTheScreen();
    expect(screen.getByText('Cebola')).toBeOnTheScreen();
  });

  it('deactivates one after confirming (US6.4)', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(
      await screen.findByRole('button', { name: t('archive.deactivate', { name: 'Ajo' }) }),
    );
    expect(
      screen.getByText(t('ingredients.deactivateQuestion', { name: 'Ajo' })),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('archive.confirmDeactivate') }));
    await waitFor(() => expect(screen.queryByText('Ajo')).toBeNull());
    expect(props.archive).toHaveBeenCalledWith('i1');
  });

  it('says so when the catalog is empty', async () => {
    await setup({ loadActive: jest.fn(async () => []) }).rendering;
    expect(await screen.findByText(t('ingredients.empty'))).toBeOnTheScreen();
  });
});
