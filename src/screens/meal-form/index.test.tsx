import { fireEvent, render, screen, within } from '@testing-library/react-native';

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
