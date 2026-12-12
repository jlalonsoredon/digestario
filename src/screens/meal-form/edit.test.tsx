import { fireEvent, render, screen, within } from '@testing-library/react-native';

import type { MealInput } from '@/domain/meal';
import type { RecordedTime } from '@/domain/time';
import { t } from '@/i18n';
import type { Meal } from '@/storage/repositories/meal-repository';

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

const utc = (iso: string) => Date.parse(iso);
const NOW = utc('2026-12-12T19:00:00Z');
const toRecordedTime = (instant: number): RecordedTime => ({
  utc: instant,
  tz: 'Europe/Madrid',
  offsetMin: 60,
});

// Fictitious record (CLAUDE.md rule 7).
const BREAKFAST: Meal = {
  id: 'meal-1',
  eatenAt: toRecordedTime(utc('2026-12-12T07:15:00Z')),
  localDate: '2026-12-12',
  mealType: 'breakfast',
  notes: 'En casa',
  items: [
    { id: 'i1', name: 'Pan', portion: 'normal' },
    { id: 'i2', name: 'Tomate', portion: null },
  ],
};

function setup(overrides: Partial<Parameters<typeof MealFormScreen>[0]> = {}) {
  const props = {
    initial: BREAKFAST as Meal | undefined,
    initialTime: toRecordedTime(NOW),
    now: () => NOW,
    toRecordedTime,
    searchSuggestions: jest.fn(async (): Promise<string[]> => []),
    save: jest.fn(async (_input: MealInput) => {}),
    onSaved: jest.fn(),
    deleteRecord: jest.fn(async () => {}),
    onDeleted: jest.fn(),
    ...overrides,
  };
  return { props, view: render(<MealFormScreen {...props} />) };
}

const foodField = (number: number) => screen.getByLabelText(t('mealForm.foodName', { number }));
const foodRow = (index: number) => screen.getByTestId(`food-row-${index}`);
const button = (name: string) => screen.getByRole('button', { name });
const pressSave = () => fireEvent.press(button(t('mealForm.save')));

describe('MealFormScreen editing (FR-024)', () => {
  it('starts from the saved meal', async () => {
    await setup().view;
    expect(screen.getByText(t('mealForm.editTitle'))).toBeOnTheScreen();
    expect(screen.getByTestId('meal-time').props.value).toBe(String(BREAKFAST.eatenAt.utc));
    expect(screen.getByTestId('meal-type').props.value).toBe('breakfast');
    expect(foodField(1).props.value).toBe('Pan');
    expect(foodField(2).props.value).toBe('Tomate');
    expect(within(foodRow(0)).getByRole('radio', { name: t('portion.normal') })).toBeChecked();
    expect(screen.getByLabelText(t('mealForm.notes')).props.value).toBe('En casa');
  });

  it('saves added foods and changed portions (scenario 2)', async () => {
    const { props, view } = setup();
    await view;
    await fireEvent.press(within(foodRow(0)).getByRole('radio', { name: t('portion.large') }));
    await fireEvent.press(button(t('mealForm.addFood')));
    await fireEvent.changeText(foodField(3), 'Aceite');
    await pressSave();

    expect(props.save).toHaveBeenCalledWith({
      eatenAt: BREAKFAST.eatenAt,
      mealType: 'breakfast',
      items: [
        { name: 'Pan', portion: 'large' },
        { name: 'Tomate', portion: null },
        { name: 'Aceite', portion: null },
      ],
      notes: 'En casa',
    });
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it('keeps the saved type when the time changes, and moves the meal (scenario 6)', async () => {
    const { props, view } = setup();
    await view;
    const otherDay = utc('2026-12-09T13:30:00Z');
    await fireEvent.changeText(screen.getByTestId('meal-time'), String(otherDay));
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ eatenAt: toRecordedTime(otherDay), mealType: 'breakfast' }),
    );
  });

  describe('removing the last food (FR-025)', () => {
    const single: Meal = { ...BREAKFAST, items: [{ id: 'i1', name: 'Pan', portion: 'normal' }] };

    it('asks whether to delete the meal; cancelling keeps it as it was', async () => {
      const { props, view } = setup({ initial: single });
      await view;
      await fireEvent.press(button(t('mealForm.removeFood', { number: 1 })));
      expect(screen.getByText(t('mealForm.removeLastQuestion'))).toBeOnTheScreen();

      await fireEvent.press(button(t('confirm.cancel')));
      expect(screen.queryByText(t('mealForm.removeLastQuestion'))).toBeNull();
      expect(foodField(1).props.value).toBe('Pan');
      expect(props.deleteRecord).not.toHaveBeenCalled();
    });

    it('deletes the whole meal if confirmed', async () => {
      const { props, view } = setup({ initial: single });
      await view;
      await fireEvent.press(button(t('mealForm.removeFood', { number: 1 })));
      await fireEvent.press(button(t('mealForm.deleteConfirm')));
      expect(props.deleteRecord).toHaveBeenCalledTimes(1);
      expect(props.onDeleted).toHaveBeenCalledTimes(1);
    });
  });

  describe('deleting (FR-026)', () => {
    it('asks for confirmation, and cancelling deletes nothing (scenario 5)', async () => {
      const { props, view } = setup();
      await view;
      await fireEvent.press(button(t('mealForm.delete')));
      expect(screen.getByText(t('mealForm.deleteQuestion'))).toBeOnTheScreen();
      await fireEvent.press(button(t('confirm.cancel')));
      expect(props.deleteRecord).not.toHaveBeenCalled();
      expect(props.onDeleted).not.toHaveBeenCalled();
    });

    it('deletes when confirmed', async () => {
      const { props, view } = setup();
      await view;
      await fireEvent.press(button(t('mealForm.delete')));
      await fireEvent.press(button(t('mealForm.deleteConfirm')));
      expect(props.deleteRecord).toHaveBeenCalledTimes(1);
      expect(props.onDeleted).toHaveBeenCalledTimes(1);
    });

    it('says so if deleting fails', async () => {
      const deleteRecord = jest.fn(async () => {
        throw new Error('io');
      });
      const { props, view } = setup({ deleteRecord });
      await view;
      await fireEvent.press(button(t('mealForm.delete')));
      await fireEvent.press(button(t('mealForm.deleteConfirm')));
      expect(await screen.findByText(t('mealForm.deleteError'))).toBeOnTheScreen();
      expect(props.onDeleted).not.toHaveBeenCalled();
    });
  });

  it('a new meal has no delete button', async () => {
    const { view } = setup({ initial: undefined });
    await view;
    expect(screen.queryByRole('button', { name: t('mealForm.delete') })).toBeNull();
  });
});

describe('hiding a suggestion (FR-010, scenario 7)', () => {
  it('a long press offers to stop suggesting it', async () => {
    const hideSuggestion = jest.fn(async () => {});
    const searchSuggestions = jest.fn(async () => ['Yogurr', 'Yogur natural']);
    await setup({ initial: undefined, hideSuggestion, searchSuggestions }).view;
    await fireEvent.changeText(foodField(1), 'yog');
    await fireEvent(await screen.findByRole('button', { name: 'Yogurr' }), 'longPress');

    await fireEvent.press(button(t('mealForm.hideSuggestion', { name: 'Yogurr' })));
    expect(hideSuggestion).toHaveBeenCalledWith('Yogurr');
    expect(screen.queryByRole('button', { name: 'Yogurr' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Yogur natural' })).toBeOnTheScreen();
    expect(foodField(1).props.value).toBe('yog');
  });
});
