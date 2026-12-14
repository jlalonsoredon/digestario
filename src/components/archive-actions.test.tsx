import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { DomainError } from '@/domain/errors';
import { errorText, t } from '@/i18n';

import { ArchiveActions } from './archive-actions';

// Fictitious recipe name (CLAUDE.md rule 7).
const NAME = 'Lentejas de prueba';
const ARCHIVE_MESSAGE = 'Mensaje de prueba al desactivar';
const button = (key: Parameters<typeof t>[0], name = NAME) =>
  screen.queryByRole('button', { name: t(key, { name }) });

describe('ArchiveActions · active (US5.1, FR-011, FR-014)', () => {
  it('"Desactivar" asks first and only then deactivates', async () => {
    const onArchive = jest.fn(async () => {});
    await render(
      <ArchiveActions
        name={NAME}
        archived={false}
        archiveMessage={ARCHIVE_MESSAGE}
        onArchive={onArchive}
      />,
    );
    await fireEvent.press(button('archive.deactivate')!);
    expect(onArchive).not.toHaveBeenCalled();
    expect(screen.getByText(ARCHIVE_MESSAGE)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: t('confirm.cancel') }));
    expect(screen.queryByText(ARCHIVE_MESSAGE)).toBeNull();

    await fireEvent.press(button('archive.deactivate')!);
    await fireEvent.press(screen.getByRole('button', { name: t('archive.confirmDeactivate') }));
    await waitFor(() => expect(onArchive).toHaveBeenCalledTimes(1));
  });

  it('never calls deactivating "eliminar" (FR-014)', async () => {
    await render(
      <ArchiveActions
        name={NAME}
        archived={false}
        archiveMessage={ARCHIVE_MESSAGE}
        onArchive={jest.fn()}
      />,
    );
    await fireEvent.press(button('archive.deactivate')!);
    expect(screen.queryByText(/elimin/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /elimin/i })).toBeNull();
  });
});

describe('ArchiveActions · deactivated (US5.3-US5.6, FR-012, FR-013)', () => {
  function archived(overrides: Partial<Parameters<typeof ArchiveActions>[0]> = {}) {
    const props = {
      name: NAME,
      archived: true,
      archiveMessage: ARCHIVE_MESSAGE,
      onReactivate: jest.fn(async (_newName?: string) => {}),
      onDelete: jest.fn(async () => {}),
      deleteBlocked: null as string | null,
      ...overrides,
    };
    return { props, rendering: render(<ArchiveActions {...props} />) };
  }

  it('"Reactivar" reactivates with its name', async () => {
    const { props, rendering } = archived();
    await rendering;
    await fireEvent.press(button('archive.reactivate')!);
    await waitFor(() => expect(props.onReactivate).toHaveBeenCalledWith(undefined));
  });

  it('a name in use asks for a new one before reactivating (US5.4)', async () => {
    const onReactivate = jest.fn(async (newName?: string) => {
      if (newName === undefined) throw new DomainError('recipe.nameTaken');
    });
    await archived({ onReactivate }).rendering;
    await fireEvent.press(button('archive.reactivate')!);
    expect(await screen.findByText(errorText('recipe.nameTaken'))).toBeOnTheScreen();
    await fireEvent.changeText(
      screen.getByLabelText(t('archive.newName', { name: NAME })),
      'Lentejas de antes',
    );
    await fireEvent.press(screen.getByRole('button', { name: t('archive.reactivateWithName') }));
    await waitFor(() => expect(onReactivate).toHaveBeenLastCalledWith('Lentejas de antes'));
  });

  it('"Eliminar definitivamente" asks first when nothing uses it (US5.5)', async () => {
    const { props, rendering } = archived();
    await rendering;
    await fireEvent.press(button('archive.delete')!);
    expect(props.onDelete).not.toHaveBeenCalled();
    expect(screen.getByText(t('archive.deleteQuestion', { name: NAME }))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('archive.confirmDelete') }));
    await waitFor(() => expect(props.onDelete).toHaveBeenCalledTimes(1));
  });

  it('when something uses it, it explains why instead of offering to delete (US5.6)', async () => {
    await archived({ deleteBlocked: 'Explicación de prueba' }).rendering;
    expect(button('archive.delete')).toBeNull();
    expect(screen.getByText('Explicación de prueba')).toBeOnTheScreen();
  });

  it('a failure says so and keeps the actions', async () => {
    const onDelete = jest.fn(async () => {
      throw new Error('fallo de prueba');
    });
    await archived({ onDelete }).rendering;
    await fireEvent.press(button('archive.delete')!);
    await fireEvent.press(screen.getByRole('button', { name: t('archive.confirmDelete') }));
    expect(await screen.findByText(t('archive.error'))).toBeOnTheScreen();
    expect(button('archive.reactivate')).not.toBeNull();
  });
});
