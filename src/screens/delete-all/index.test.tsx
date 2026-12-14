import { fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';

import { DeleteAllScreen } from './index';

function setup(wipe = jest.fn(async () => {})) {
  const props = { wipe, onDone: jest.fn(), onCancel: jest.fn() };
  return { props, rendering: render(<DeleteAllScreen {...props} />) };
}

const confirmButton = () => screen.getByRole('button', { name: t('deleteAll.confirm') });
const typeWord = (text: string) =>
  fireEvent.changeText(screen.getByLabelText(t('deleteAll.inputLabel')), text);

describe('DeleteAllScreen (FR-028)', () => {
  it('explains that the wipe is final', async () => {
    await setup().rendering;
    expect(screen.getByText(t('deleteAll.explanation'))).toBeOnTheScreen();
  });

  it('names the recipes, the ingredients and the saved products among what is deleted (spec 3, FR-031)', async () => {
    await setup().rendering;
    const text = t('deleteAll.explanation');
    expect(text).toMatch(/recetas/);
    expect(text).toMatch(/ingredientes/);
    expect(text).toMatch(/productos/);
    expect(screen.getByText(text)).toBeOnTheScreen();
  });

  it('enables the button only with the exact word "BORRAR"', async () => {
    const { props, rendering } = setup();
    await rendering;
    expect(confirmButton()).toBeDisabled();
    for (const wrong of ['borrar', 'BORRA', 'BORRAR ', ' BORRAR', 'Borrar']) {
      await typeWord(wrong);
      expect(confirmButton()).toBeDisabled();
    }
    await fireEvent.press(confirmButton());
    expect(props.wipe).not.toHaveBeenCalled();

    await typeWord('BORRAR');
    expect(confirmButton()).toBeEnabled();
  });

  it('wipes and then finishes', async () => {
    const { props, rendering } = setup();
    await rendering;
    await typeWord('BORRAR');
    await fireEvent.press(confirmButton());
    expect(props.wipe).toHaveBeenCalledTimes(1);
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });

  it('cancelling deletes nothing', async () => {
    const { props, rendering } = setup();
    await rendering;
    await typeWord('BORRAR');
    await fireEvent.press(screen.getByRole('button', { name: t('deleteAll.cancel') }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.wipe).not.toHaveBeenCalled();
  });

  it('says so if the wipe fails, and does not finish', async () => {
    const wipe = jest.fn(async () => {
      throw new Error('io');
    });
    const { props, rendering } = setup(wipe);
    await rendering;
    await typeWord('BORRAR');
    await fireEvent.press(confirmButton());
    expect(await screen.findByText(t('deleteAll.error'))).toBeOnTheScreen();
    expect(props.onDone).not.toHaveBeenCalled();
  });
});
