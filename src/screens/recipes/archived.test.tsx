import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { t } from '@/i18n';

import { ArchivedRecipesScreen } from './archived';

// Fictitious recipes (CLAUDE.md rule 7).
function setup(
  initial = [
    { id: 'r1', name: 'Crema de prueba', meals: 0 },
    { id: 'r2', name: 'Lentejas de prueba', meals: 2 },
    { id: 'r3', name: 'Sopa de prueba', meals: 1 },
  ],
) {
  let recipes = initial;
  const props = {
    loadArchived: jest.fn(async () => recipes),
    reactivate: jest.fn(async (id: string, _newName?: string) => {
      recipes = recipes.filter((recipe) => recipe.id !== id);
    }),
    deletePermanently: jest.fn(async (id: string) => {
      recipes = recipes.filter((recipe) => recipe.id !== id);
    }),
  };
  return { props, rendering: render(<ArchivedRecipesScreen {...props} />) };
}

describe('ArchivedRecipesScreen (US5.2-US5.6)', () => {
  it('lists the deactivated recipes; the ones meals use explain why they stay', async () => {
    await setup().rendering;
    expect(await screen.findByText('Crema de prueba')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: t('archive.delete', { name: 'Crema de prueba' }) }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: t('archive.delete', { name: 'Lentejas de prueba' }) }),
    ).toBeNull();
    expect(screen.getByText(t('recipes.inUseMany', { count: 2 }))).toBeOnTheScreen();
    expect(screen.getByText(t('recipes.inUseOne'))).toBeOnTheScreen();
  });

  it('reactivating takes it off this list', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(
      await screen.findByRole('button', {
        name: t('archive.reactivate', { name: 'Crema de prueba' }),
      }),
    );
    await waitFor(() => expect(screen.queryByText('Crema de prueba')).toBeNull());
    expect(props.reactivate).toHaveBeenCalledWith('r1', undefined);
  });

  it('deleting for good takes it off this list', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(
      await screen.findByRole('button', { name: t('archive.delete', { name: 'Crema de prueba' }) }),
    );
    await fireEvent.press(screen.getByRole('button', { name: t('archive.confirmDelete') }));
    await waitFor(() => expect(screen.queryByText('Crema de prueba')).toBeNull());
    expect(props.deletePermanently).toHaveBeenCalledWith('r1');
  });

  it('says so when there are none', async () => {
    await setup([]).rendering;
    expect(await screen.findByText(t('recipes.archivedEmpty'))).toBeOnTheScreen();
  });
});
