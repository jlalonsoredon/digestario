import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import type { MealInput } from '@/domain/meal';
import type { RecordedTime } from '@/domain/time';
import { t } from '@/i18n';

import { MealFormScreen } from './index';

// Native pickers are replaced by plain text fields: these tests cover the form, not @expo/ui.
jest.mock('@/components/date-time-field', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    DateTimeField: (props: { value: number; onChange: (utc: number) => void; testID: string }) =>
      createElement(TextInput, {
        testID: props.testID,
        value: String(props.value),
        onChangeText: (text: string) => props.onChange(Number(text)),
      }),
  };
});
jest.mock('@/components/select', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Select: (props: {
      value: string | null;
      onChange: (value: string | null) => void;
      testID: string;
    }) =>
      createElement(TextInput, {
        testID: props.testID,
        value: props.value ?? '',
        onChangeText: (text: string) => props.onChange(text === '' ? null : text),
      }),
  };
});

const MADRID = 60;
const utc = (iso: string) => Date.parse(iso);
const NOW = utc('2026-12-10T07:15:00Z'); // 08:15 in Madrid
const toRecordedTime = (instant: number): RecordedTime => ({
  utc: instant,
  tz: 'Europe/Madrid',
  offsetMin: MADRID,
});

function setup(overrides: Partial<Parameters<typeof MealFormScreen>[0]> = {}) {
  const props = {
    initialTime: toRecordedTime(NOW),
    now: () => NOW,
    toRecordedTime,
    searchSuggestions: jest.fn(async (): Promise<string[]> => []),
    save: jest.fn(async (_input: MealInput) => {}),
    onSaved: jest.fn(),
    ...overrides,
  };
  return { props, view: render(<MealFormScreen {...props} />) };
}

const foodField = (number: number) => screen.getByLabelText(t('mealForm.foodName', { number }));
const foodRow = (index: number) => screen.getByTestId(`food-row-${index}`);
const pressSave = () => fireEvent.press(screen.getByRole('button', { name: t('mealForm.save') }));

describe('MealFormScreen', () => {
  it('proposes the current time and the meal type for that hour', async () => {
    const { view } = setup();
    await view;
    expect(screen.getByTestId('meal-time').props.value).toBe(String(NOW));
    expect(screen.getByTestId('meal-type').props.value).toBe('breakfast');
  });

  it('updates the proposed type when the time changes', async () => {
    const { view } = setup();
    await view;
    await fireEvent.changeText(
      screen.getByTestId('meal-time'),
      String(utc('2026-12-10T12:30:00Z')),
    );
    expect(screen.getByTestId('meal-type').props.value).toBe('lunch');
  });

  it('keeps a type chosen by hand when the time changes', async () => {
    const { view } = setup();
    await view;
    await fireEvent.changeText(screen.getByTestId('meal-type'), 'dinner');
    await fireEvent.changeText(
      screen.getByTestId('meal-time'),
      String(utc('2026-12-10T12:30:00Z')),
    );
    expect(screen.getByTestId('meal-type').props.value).toBe('dinner');
  });

  it('saves several foods with their portions', async () => {
    const { props, view } = setup();
    await view;
    await fireEvent.changeText(foodField(1), 'Café con leche');
    await fireEvent.press(within(foodRow(0)).getByRole('radio', { name: t('portion.normal') }));
    await fireEvent.press(screen.getByRole('button', { name: t('mealForm.addFood') }));
    await fireEvent.changeText(foodField(2), 'Tostada con aceite');
    await fireEvent.press(within(foodRow(1)).getByRole('radio', { name: t('portion.large') }));
    await fireEvent.changeText(screen.getByLabelText(t('mealForm.notes')), 'En casa');
    await pressSave();

    expect(props.save).toHaveBeenCalledWith({
      eatenAt: toRecordedTime(NOW),
      mealType: 'breakfast',
      items: [
        { name: 'Café con leche', portion: 'normal' },
        { name: 'Tostada con aceite', portion: 'large' },
      ],
      notes: 'En casa',
    });
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it('lets the portion and the meal type be left empty', async () => {
    const { props, view } = setup();
    await view;
    await fireEvent.changeText(screen.getByTestId('meal-type'), '');
    await fireEvent.changeText(foodField(1), 'Agua');
    const normal = within(foodRow(0)).getByRole('radio', { name: t('portion.normal') });
    await fireEvent.press(normal);
    await fireEvent.press(normal); // pressing the chosen portion again clears it
    await pressSave();

    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ mealType: null, items: [{ name: 'Agua', portion: null }] }),
    );
  });

  it('suggests foods from the history and fills the field when one is chosen', async () => {
    const searchSuggestions = jest.fn(async (text: string) =>
      text === 'yog' ? ['Yogur natural'] : [],
    );
    const { view } = setup({ searchSuggestions });
    await view;
    await fireEvent.changeText(foodField(1), 'yog');

    const suggestion = await screen.findByRole('button', { name: 'Yogur natural' });
    await fireEvent.press(suggestion);
    expect(foodField(1).props.value).toBe('Yogur natural');
    expect(screen.queryByRole('button', { name: 'Yogur natural' })).toBeNull();
  });

  it('does not save without foods and says why', async () => {
    const { props, view } = setup();
    await view;
    await pressSave();
    expect(screen.getByText(t('error.meal.noItems'))).toBeOnTheScreen();
    expect(props.save).not.toHaveBeenCalled();
  });

  it('does not save a time in the future and says why', async () => {
    const { props, view } = setup();
    await view;
    await fireEvent.changeText(foodField(1), 'Pan');
    await fireEvent.changeText(screen.getByTestId('meal-time'), String(NOW + 3_600_000));
    await pressSave();
    expect(screen.getByText(t('error.time.inFuture'))).toBeOnTheScreen();
    expect(props.save).not.toHaveBeenCalled();
  });

  it('keeps what was written when saving fails', async () => {
    const save = jest.fn(async () => {
      throw new Error('disk full');
    });
    const { props, view } = setup({ save });
    await view;
    await fireEvent.changeText(foodField(1), 'Pan');
    await pressSave();

    expect(await screen.findByText(t('mealForm.saveError'))).toBeOnTheScreen();
    expect(foodField(1).props.value).toBe('Pan');
    expect(props.onSaved).not.toHaveBeenCalled();
  });

  it('limits text lengths and warns near the limit', async () => {
    const { view } = setup();
    await view;
    expect(foodField(1).props.maxLength).toBe(100);
    expect(screen.getByLabelText(t('mealForm.notes')).props.maxLength).toBe(1000);
    await fireEvent.changeText(foodField(1), 'a'.repeat(95));
    expect(screen.getByText('95/100')).toBeOnTheScreen();
  });
});

describe('MealFormScreen · scanning (spec 2, FR-001, FR-012, FR-013, FR-039)', () => {
  const CODE = '2000000000015'; // fictitious, GS1 internal range
  const OTHER = '2000000000022';
  const scanButton = (number: number) =>
    screen.getByRole('button', { name: t('mealForm.scan', { number }) });

  /** The scanner's answer: the code with the panel's name, the code alone, or nothing. */
  function scanning(answer: { code: string; name: string | null } | null) {
    return { scanBarcode: jest.fn(async () => answer) };
  }

  it('"Añadir a la toma" fills the name and saves the food with its code', async () => {
    const { props, view } = setup(scanning({ code: CODE, name: 'Galletas de prueba' }));
    await view;
    await fireEvent.press(scanButton(1));

    expect(foodField(1).props.value).toBe('Galletas de prueba');
    await fireEvent.press(within(foodRow(0)).getByRole('radio', { name: t('portion.normal') }));
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [{ name: 'Galletas de prueba', portion: 'normal', barcode: CODE }],
      }),
    );
  });

  it('"Añadir a la toma" replaces a name typed before', async () => {
    const { props, view } = setup(scanning({ code: CODE, name: 'Galletas de prueba' }));
    await view;
    await fireEvent.changeText(foodField(1), 'Lo que escribí');
    await fireEvent.press(scanButton(1));
    expect(foodField(1).props.value).toBe('Galletas de prueba');
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [{ name: 'Galletas de prueba', portion: null, barcode: CODE }],
      }),
    );
  });

  it('lets the added name be edited and keeps the code', async () => {
    const { props, view } = setup(scanning({ code: CODE, name: 'Galletas de prueba' }));
    await view;
    await fireEvent.press(scanButton(1));
    await fireEvent.changeText(foodField(1), 'Mis galletas');
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ name: 'Mis galletas', portion: null, barcode: CODE }] }),
    );
  });

  it('"Añadir sin nombre" links the code and keeps the name as it was', async () => {
    const { props, view } = setup(scanning({ code: CODE, name: null }));
    await view;
    await fireEvent.changeText(foodField(1), 'Ñoquis de prueba');
    await fireEvent.press(scanButton(1));
    expect(foodField(1).props.value).toBe('Ñoquis de prueba');
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [{ name: 'Ñoquis de prueba', portion: null, barcode: CODE }],
      }),
    );
  });

  it('"Añadir sin nombre" on an empty food leaves the name to type', async () => {
    const { props, view } = setup(scanning({ code: CODE, name: null }));
    await view;
    await fireEvent.press(scanButton(1));
    expect(foodField(1).props.value).toBe('');
    await fireEvent.changeText(foodField(1), 'Galletas');
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ name: 'Galletas', portion: null, barcode: CODE }] }),
    );
  });

  it('changes nothing when the scanner is cancelled', async () => {
    const { props, view } = setup(scanning(null));
    await view;
    await fireEvent.changeText(foodField(1), 'Pan');
    await fireEvent.press(scanButton(1));
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ name: 'Pan', portion: null }] }),
    );
  });

  it('shows no lookup state under the foods: no "Buscando…", messages or "Reintentar" (FR-040)', async () => {
    const { view } = setup(scanning({ code: CODE, name: null }));
    await view;
    await fireEvent.press(scanButton(1));
    expect(screen.queryByText(t('panel.searching'))).toBeNull();
    expect(screen.queryByText(t('panel.notFound'))).toBeNull();
    expect(screen.queryByText(t('panel.failedNetwork'))).toBeNull();
    expect(screen.queryByText(t('panel.disabled'))).toBeNull();
    expect(screen.queryByRole('button', { name: t('panel.retry') })).toBeNull();
  });

  it('scans each food on its own', async () => {
    const { props, view } = setup(scanning({ code: CODE, name: 'Galletas de prueba' }));
    await view;
    await fireEvent.changeText(foodField(1), 'Café');
    await fireEvent.press(screen.getByRole('button', { name: t('mealForm.addFood') }));
    await fireEvent.press(scanButton(2));
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          { name: 'Café', portion: null },
          { name: 'Galletas de prueba', portion: null, barcode: CODE },
        ],
      }),
    );
  });

  it('offers scanning when editing, keeps a saved code and lets a new scan change it', async () => {
    const initial = {
      id: 'meal-1',
      eatenAt: toRecordedTime(utc('2026-12-10T07:00:00Z')),
      localDate: '2026-12-10',
      mealType: 'breakfast' as const,
      notes: null,
      items: [
        { id: 'item-1', name: 'Galletas', portion: 'normal' as const, barcode: CODE },
        { id: 'item-2', name: 'Café', portion: null },
      ],
    };
    const { props, view } = setup({
      initial,
      ...scanning({ code: OTHER, name: 'Otras galletas' }),
    });
    await view;
    await pressSave();
    expect(props.save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        items: [
          { name: 'Galletas', portion: 'normal', barcode: CODE },
          { name: 'Café', portion: null },
        ],
      }),
    );

    await fireEvent.press(scanButton(1));
    await pressSave();
    expect(props.save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        items: [
          { name: 'Otras galletas', portion: 'normal', barcode: OTHER },
          { name: 'Café', portion: null },
        ],
      }),
    );
  });

  it('an answer after the form is closed changes nothing and does not fail', async () => {
    let answer: (value: { code: string; name: string | null } | null) => void = () => undefined;
    const scanBarcode = jest.fn(
      () => new Promise<{ code: string; name: string | null } | null>((r) => (answer = r)),
    );
    const { props, view } = setup({ scanBarcode });
    const rendered = await view;
    await fireEvent.press(scanButton(1));
    await rendered.unmount();
    await act(async () => answer({ code: CODE, name: 'Galletas de prueba' }));
    expect(props.save).not.toHaveBeenCalled();
  });

  it('picking a suggestion unlinks the food from the code (FR-015)', async () => {
    const searchSuggestions = jest.fn(async () => ['Ñoquis caseros']);
    const { props, view } = setup({
      ...scanning({ code: CODE, name: 'Ñoquis de prueba' }),
      searchSuggestions,
    });
    await view;
    await fireEvent.press(scanButton(1));
    await fireEvent.changeText(foodField(1), 'Ñoq');
    await fireEvent.press(await screen.findByRole('button', { name: 'Ñoquis caseros' }));
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ name: 'Ñoquis caseros', portion: null }] }),
    );
  });
});

describe('MealFormScreen · product sheet (spec 2, FR-027)', () => {
  const CODE = '2000000000015';

  it('opens the sheet of a scanned food with its code', async () => {
    const showProduct = jest.fn();
    const { view } = setup({
      scanBarcode: jest.fn(async () => ({ code: CODE, name: 'Galletas de prueba' })),
      showProduct,
    });
    await view;
    expect(
      screen.queryByRole('button', { name: t('mealForm.showProduct', { number: 1 }) }),
    ).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('mealForm.scan', { number: 1 }) }));
    await fireEvent.press(
      screen.getByRole('button', { name: t('mealForm.showProduct', { number: 1 }) }),
    );
    expect(showProduct).toHaveBeenCalledWith(CODE);
  });
});
