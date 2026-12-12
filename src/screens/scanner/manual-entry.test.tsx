import { fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';

import { ManualEntryScreen } from './manual-entry';

// Fictitious codes in the GS1 internal range 200-299, as in src/domain/barcode.test.ts.
function setup() {
  const props = { onCode: jest.fn(), onBack: jest.fn() };
  return { props, rendering: render(<ManualEntryScreen {...props} />) };
}

const field = () => screen.getByLabelText(t('manualEntry.field'));
const use = () => fireEvent.press(screen.getByRole('button', { name: t('manualEntry.use') }));

describe('ManualEntryScreen (FR-007, FR-008, FR-009, SC-005)', () => {
  it('offers a numeric field', async () => {
    await setup().rendering;
    expect(field().props.keyboardType).toBe('number-pad');
    expect(screen.getByRole('header', { name: t('manualEntry.title') })).toBeOnTheScreen();
  });

  it.each([
    ['EAN-13', '2000000000015', '2000000000015'],
    ['EAN-8', '20000004', '20000004'],
    ['UPC-A', '200000000011', '0200000000011'],
    ['UPC-E', '01234505', '0012000003455'],
    ['EAN-13 with spaces', '200 0000 000015', '2000000000015'],
  ])('a valid %s returns the same normalized code as the scanner', async (_name, typed, code) => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.changeText(field(), typed);
    await use();
    expect(props.onCode).toHaveBeenCalledWith(code);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['a wrong check digit', '2000000000016'],
    ['an unsupported length', '200000000'],
    ['letters', '20000000000AB'],
    ['nothing', ''],
  ])('rejects %s with an explanation and returns nothing', async (_name, typed) => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.changeText(field(), typed);
    await use();
    expect(props.onCode).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(t('error.barcode.invalid'));
  });

  it('clears the explanation once the code is changed', async () => {
    const { rendering } = setup();
    await rendering;
    await fireEvent.changeText(field(), '2000000000016');
    await use();
    await fireEvent.changeText(field(), '2000000000015');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('goes back without a code', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(screen.getByRole('button', { name: t('manualEntry.back') }));
    expect(props.onBack).toHaveBeenCalledTimes(1);
    expect(props.onCode).not.toHaveBeenCalled();
  });
});
