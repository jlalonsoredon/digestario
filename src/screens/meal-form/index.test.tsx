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

describe('MealFormScreen · scanning (spec 2, FR-001, FR-012, FR-013)', () => {
  const CODE = '2000000000015'; // fictitious, GS1 internal range
  const OTHER = '2000000000022';
  const scanButton = (number: number) =>
    screen.getByRole('button', { name: t('mealForm.scan', { number }) });

  function deferred<T>() {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }

  function scanning(code: string | null, name: string | null) {
    return {
      scanBarcode: jest.fn(async () => code),
      resolveBarcode: jest.fn(async (_code: string) => ({ name })),
    };
  }

  it('fills the name from a scanned code and saves the food with its code', async () => {
    const scan = scanning(CODE, 'Galletas de prueba');
    const { props, view } = setup(scan);
    await view;
    await fireEvent.press(scanButton(1));

    expect(scan.resolveBarcode).toHaveBeenCalledWith(CODE);
    expect(foodField(1).props.value).toBe('Galletas de prueba');
    await fireEvent.press(within(foodRow(0)).getByRole('radio', { name: t('portion.normal') }));
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [{ name: 'Galletas de prueba', portion: 'normal', barcode: CODE }],
      }),
    );
  });

  it('shows "Buscando…" while the name is being resolved', async () => {
    const answer = deferred<{ name: string | null }>();
    const { view } = setup({
      scanBarcode: jest.fn(async () => CODE),
      resolveBarcode: jest.fn(() => answer.promise),
    });
    await view;
    await fireEvent.press(scanButton(1));
    expect(screen.getByText(t('mealForm.searching'))).toBeOnTheScreen();
    await act(async () => answer.resolve({ name: 'Galletas de prueba' }));
    expect(screen.queryByText(t('mealForm.searching'))).toBeNull();
    expect(foodField(1).props.value).toBe('Galletas de prueba');
  });

  it('lets the proposed name be edited and keeps the code', async () => {
    const { props, view } = setup(scanning(CODE, 'Galletas de prueba'));
    await view;
    await fireEvent.press(scanButton(1));
    await fireEvent.changeText(foodField(1), 'Mis galletas');
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ name: 'Mis galletas', portion: null, barcode: CODE }] }),
    );
  });

  it('keeps the code with an empty name to type when nothing is known', async () => {
    const { props, view } = setup(scanning(CODE, null));
    await view;
    await fireEvent.press(scanButton(1));
    expect(foodField(1).props.value).toBe('');
    await fireEvent.changeText(foodField(1), 'Galletas');
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ name: 'Galletas', portion: null, barcode: CODE }] }),
    );
  });

  it('changes nothing when the scanner is closed without a code', async () => {
    const scan = scanning(null, 'x');
    const { props, view } = setup(scan);
    await view;
    await fireEvent.changeText(foodField(1), 'Pan');
    await fireEvent.press(scanButton(1));
    expect(scan.resolveBarcode).not.toHaveBeenCalled();
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ name: 'Pan', portion: null }] }),
    );
  });

  it('scans each food on its own', async () => {
    const scan = scanning(CODE, 'Galletas de prueba');
    const { props, view } = setup(scan);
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
    const scan = scanning(OTHER, 'Otras galletas');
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
    const { props, view } = setup({ initial, ...scan });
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
});

describe('MealFormScreen · unknown products and failed lookups (spec 2, FR-021, FR-022)', () => {
  const CODE = '2000000000015'; // fictitious, GS1 internal range
  type Answer = { name: string | null; status: 'found' | 'not_found' | 'failed' | 'disabled' };
  const scanButton = (number: number) =>
    screen.getByRole('button', { name: t('mealForm.scan', { number }) });
  const retryButton = (number: number) =>
    screen.queryByRole('button', { name: t('mealForm.retry', { number }) });

  /** resolveBarcode whose answers the test releases one by one. */
  function controlled() {
    const pending: ((answer: Answer) => void)[] = [];
    const resolveBarcode = jest.fn(
      (_code: string) => new Promise<Answer>((resolve) => pending.push(resolve)),
    );
    const answer = async (value: Answer) => {
      const next = pending.shift();
      if (!next) throw new Error('no lookup waiting');
      await act(async () => next(value));
    };
    return { scanBarcode: jest.fn(async () => CODE), resolveBarcode, answer };
  }

  it('says when Open Food Facts does not know the product and leaves the name to type', async () => {
    const lookup = controlled();
    const { props, view } = setup(lookup);
    await view;
    await fireEvent.press(scanButton(1));
    await lookup.answer({ name: null, status: 'not_found' });

    expect(within(foodRow(0)).getByText(t('mealForm.scanNotFound'))).toBeOnTheScreen();
    expect(foodField(1).props.value).toBe('');
    expect(retryButton(1)).toBeNull();
    await fireEvent.changeText(foodField(1), 'Ñoquis de prueba');
    expect(within(foodRow(0)).queryByText(t('mealForm.scanNotFound'))).toBeNull();
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [{ name: 'Ñoquis de prueba', portion: null, barcode: CODE }],
      }),
    );
  });

  it('treats a known product without any name like an unknown one', async () => {
    const lookup = controlled();
    const { view } = setup(lookup);
    await view;
    await fireEvent.press(scanButton(1));
    await lookup.answer({ name: null, status: 'found' });
    expect(within(foodRow(0)).getByText(t('mealForm.scanNotFound'))).toBeOnTheScreen();
  });

  it('says when lookups are off and the code is not on the phone', async () => {
    const lookup = controlled();
    const { view } = setup(lookup);
    await view;
    await fireEvent.press(scanButton(1));
    await lookup.answer({ name: null, status: 'disabled' });
    expect(within(foodRow(0)).getByText(t('mealForm.scanNoLookup'))).toBeOnTheScreen();
    expect(retryButton(1)).toBeNull();
  });

  it('on a failed lookup: message and "Reintentar", one new lookup per press', async () => {
    const lookup = controlled();
    const { view } = setup(lookup);
    await view;
    await fireEvent.press(scanButton(1));
    await lookup.answer({ name: null, status: 'failed' });

    expect(within(foodRow(0)).getByText(t('mealForm.scanFailed'))).toBeOnTheScreen();
    const retry = retryButton(1);
    expect(retry).not.toBeNull();
    await fireEvent.press(retry!);
    expect(lookup.resolveBarcode).toHaveBeenCalledTimes(2);
    expect(lookup.resolveBarcode).toHaveBeenLastCalledWith(CODE);
    // While it is being retried there is nothing to press again.
    expect(retryButton(1)).toBeNull();
    expect(screen.getByText(t('mealForm.searching'))).toBeOnTheScreen();

    await lookup.answer({ name: 'Ñoquis de prueba', status: 'found' });
    expect(foodField(1).props.value).toBe('Ñoquis de prueba');
    expect(within(foodRow(0)).queryByText(t('mealForm.scanFailed'))).toBeNull();
    expect(lookup.resolveBarcode).toHaveBeenCalledTimes(2); // no automatic retries
  });

  it('never overwrites what was typed before the answer arrived', async () => {
    const lookup = controlled();
    const { view } = setup(lookup);
    await view;
    await fireEvent.press(scanButton(1));
    await fireEvent.changeText(foodField(1), 'Lo que escribí');
    await lookup.answer({ name: 'Ñoquis de prueba', status: 'found' });
    expect(foodField(1).props.value).toBe('Lo que escribí');
  });

  it('an answer for a removed food fills no other food', async () => {
    const lookup = controlled();
    const { view } = setup(lookup);
    await view;
    await fireEvent.press(screen.getByRole('button', { name: t('mealForm.addFood') }));
    await fireEvent.changeText(foodField(2), 'Café');
    await fireEvent.press(scanButton(1));
    await fireEvent.press(
      screen.getByRole('button', { name: t('mealForm.removeFood', { number: 1 }) }),
    );
    await lookup.answer({ name: 'Ñoquis de prueba', status: 'found' });
    expect(foodField(1).props.value).toBe('Café');
    expect(screen.queryByDisplayValue('Ñoquis de prueba')).toBeNull();
  });

  it('an answer after the form is closed changes nothing and does not fail', async () => {
    const lookup = controlled();
    const { props, view } = setup(lookup);
    const rendered = await view;
    await fireEvent.press(scanButton(1));
    await rendered.unmount();
    await expect(
      lookup.answer({ name: 'Ñoquis de prueba', status: 'found' }),
    ).resolves.toBeUndefined();
    expect(props.save).not.toHaveBeenCalled();
  });

  it('picking a suggestion unlinks the food from the code (FR-015)', async () => {
    const lookup = controlled();
    const searchSuggestions = jest.fn(async () => ['Ñoquis caseros']);
    const { props, view } = setup({ ...lookup, searchSuggestions });
    await view;
    await fireEvent.press(scanButton(1));
    await lookup.answer({ name: 'Ñoquis de prueba', status: 'found' });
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
      scanBarcode: jest.fn(async () => CODE),
      resolveBarcode: jest.fn(async () => ({
        name: 'Galletas de prueba',
        status: 'found' as const,
      })),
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
