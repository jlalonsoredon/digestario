import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { t } from '@/i18n';

import { ArchivedIngredientsScreen, whereUsed } from './archived';

// Fictitious ingredients (CLAUDE.md rule 7).
function setup() {
  let items = [
    { id: 'i1', name: 'Perejil', recipes: [] as string[], meals: 0 },
    { id: 'i2', name: 'Cebolla', recipes: ['Lentejas de prueba', 'Sopa de prueba'], meals: 2 },
  ];
  const props = {
    loadArchived: jest.fn(async () => items),
    reactivate: jest.fn(async (id: string, _newName?: string) => {
      items = items.filter((item) => item.id !== id);
    }),
    deletePermanently: jest.fn(async (id: string) => {
      items = items.filter((item) => item.id !== id);
    }),
  };
  return { props, rendering: render(<ArchivedIngredientsScreen {...props} />) };
}

describe('ArchivedIngredientsScreen (US6.5, US6.6)', () => {
  it('an unused one can be deleted for good; a used one says where it is used', async () => {
    const { props, rendering } = setup();
    await rendering;
    expect(
      screen.queryByRole('button', { name: t('archive.delete', { name: 'Cebolla' }) }),
    ).toBeNull();
    expect(
      screen.getByText(whereUsed({ recipes: ['Lentejas de prueba', 'Sopa de prueba'], meals: 2 })!),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: t('archive.delete', { name: 'Perejil' }) }),
    );
    await fireEvent.press(screen.getByRole('button', { name: t('archive.confirmDelete') }));
    await waitFor(() => expect(screen.queryByText('Perejil')).toBeNull());
    expect(props.deletePermanently).toHaveBeenCalledWith('i1');
  });

  it('reactivating takes it off this list', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(
      await screen.findByRole('button', { name: t('archive.reactivate', { name: 'Cebolla' }) }),
    );
    await waitFor(() => expect(screen.queryByText('Cebolla')).toBeNull());
    expect(props.reactivate).toHaveBeenCalledWith('i2', undefined);
  });
});

describe('whereUsed (FR-013)', () => {
  it('names the recipes and counts the meals', () => {
    expect(whereUsed({ recipes: [], meals: 0 })).toBeNull();
    expect(whereUsed({ recipes: ['Sopa de prueba'], meals: 0 })).toBe(
      t('ingredients.inUse', {
        where: t('ingredients.usedByRecipeOne', { names: 'Sopa de prueba' }),
      }),
    );
    expect(whereUsed({ recipes: ['A', 'B'], meals: 1 })).toBe(
      t('ingredients.inUse', {
        where: `${t('ingredients.usedByRecipesMany', { names: 'A, B' })}; ${t('ingredients.usedByMealOne')}`,
      }),
    );
    expect(whereUsed({ recipes: [], meals: 3 })).toBe(
      t('ingredients.inUse', { where: t('ingredients.usedByMealsMany', { count: 3 }) }),
    );
  });
});
