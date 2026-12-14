import { fireEvent, render, screen } from '@testing-library/react-native';

import type { DishSnapshot } from '@/domain/dish';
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

const NOW = Date.parse('2026-12-10T12:15:00Z');
const toRecordedTime = (instant: number): RecordedTime => ({
  utc: instant,
  tz: 'Europe/Madrid',
  offsetMin: 60,
});

// Fictitious recipe copy (CLAUDE.md rule 7).
const DISH: DishSnapshot = {
  recipeId: 'recipe-1',
  finalWeightG: 900,
  modified: false,
  ingredients: [
    {
      ingredientId: 'ing-1',
      name: 'Lentejas',
      barcode: null,
      amount: { quantity: 200, unit: 'g' },
      off: null,
    },
    { ingredientId: 'ing-2', name: 'Ajo', barcode: null, amount: null, off: null },
  ],
};

function setup(overrides: Partial<Parameters<typeof MealFormScreen>[0]> = {}) {
  const mocks = {
    initialTime: toRecordedTime(NOW),
    now: () => NOW,
    toRecordedTime,
    searchSuggestions: jest.fn(async () => [
      { kind: 'recipe' as const, id: 'recipe-1', name: 'Lentejas de prueba' },
    ]),
    loadDish: jest.fn(async (_recipeId: string) => DISH),
    save: jest.fn(async (_input: MealInput) => {}),
    onSaved: jest.fn(),
    showRecipe: jest.fn(),
  };
  return { props: mocks, view: render(<MealFormScreen {...mocks} {...overrides} />) };
}

const foodField = (number: number) => screen.getByLabelText(t('mealForm.foodName', { number }));
const pressSave = () => fireEvent.press(screen.getByRole('button', { name: t('mealForm.save') }));

async function pickRecipe() {
  await fireEvent.changeText(foodField(1), 'lent');
  await fireEvent.press(
    await screen.findByRole('button', {
      name: t('mealForm.recipeSuggestion', { name: 'Lentejas de prueba' }),
    }),
  );
}

describe('MealFormScreen · recipe dishes (spec 3, US2.1-US2.3, research R4)', () => {
  it('picking a recipe loads its copy and saving sends it with the food', async () => {
    const { props, view } = setup();
    await view;
    await pickRecipe();
    expect(props.loadDish).toHaveBeenCalledWith('recipe-1');
    expect(foodField(1).props.value).toBe('Lentejas de prueba');
    await fireEvent.press(screen.getByRole('radio', { name: t('portion.normal') }));
    await pressSave();

    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [{ name: 'Lentejas de prueba', portion: 'normal', dish: DISH }],
      }),
    );
  });

  it('typing over the name drops the copy: the food is saved loose', async () => {
    const { props, view } = setup();
    await view;
    await pickRecipe();
    await fireEvent.changeText(foodField(1), 'Lentejas de otra forma');
    await pressSave();
    const saved = props.save.mock.calls[0]![0];
    expect(saved.items).toEqual([{ name: 'Lentejas de otra forma', portion: null }]);
    expect(saved.items[0]).not.toHaveProperty('dish');
  });

  it('a recipe that cannot be loaded leaves the food loose and says so', async () => {
    const { props, view } = setup({
      loadDish: jest.fn(async () => {
        throw new Error('fallo de prueba');
      }),
    });
    await view;
    await pickRecipe();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('mealForm.dishLoadError'));
    await pressSave();
    expect(props.save.mock.calls[0]![0].items[0]).not.toHaveProperty('dish');
  });

  it('editing a meal with a dish keeps its copy', async () => {
    const initial: Meal = {
      id: 'meal-1',
      eatenAt: toRecordedTime(NOW - 3_600_000),
      localDate: '2026-12-10',
      mealType: 'lunch',
      notes: null,
      items: [
        {
          id: 'item-1',
          name: 'Lentejas de prueba',
          portion: 'small',
          dish: DISH,
          recipe: { modified: false, active: true },
        },
      ],
    };
    const { props, view } = setup({ initial });
    await view;
    await fireEvent.press(screen.getByRole('radio', { name: t('portion.large') }));
    await pressSave();
    expect(props.save.mock.calls[0]![0].items).toEqual([
      { name: 'Lentejas de prueba', portion: 'large', dish: DISH },
    ]);
  });

  it('shows the dish under its food, folded, and opens the recipe', async () => {
    const { props, view } = setup();
    await view;
    await pickRecipe();
    const toggle = screen.getByRole('button', {
      name: t('dish.toggle', { name: 'Lentejas de prueba' }),
    });
    expect(screen.queryByText('Ajo')).toBeNull();
    await fireEvent.press(toggle);
    expect(screen.getByText('Ajo')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('dish.showRecipe') }));
    expect(props.showRecipe).toHaveBeenCalledWith('recipe-1');
  });

  it('scanning a code on a dish makes it a loose product: the copy is dropped', async () => {
    const scanBarcode = jest.fn(async () => ({
      code: '2000000000053',
      name: 'Tomate frito de prueba',
    }));
    const { props, view } = setup({ scanBarcode });
    await view;
    await pickRecipe();
    await fireEvent.press(screen.getByRole('button', { name: t('mealForm.scan', { number: 1 }) }));
    await pressSave();
    expect(props.save.mock.calls[0]![0].items).toEqual([
      { name: 'Tomate frito de prueba', portion: null, barcode: '2000000000053' },
    ]);
  });
});
