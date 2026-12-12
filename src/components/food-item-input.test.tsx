import { fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';

import { FoodItemInput } from './food-item-input';

function setup(overrides: Partial<Parameters<typeof FoodItemInput>[0]> = {}) {
  const props = {
    index: 1,
    name: '',
    portion: null,
    onChangeName: jest.fn(),
    onChangePortion: jest.fn(),
    searchSuggestions: jest.fn(async (): Promise<string[]> => []),
    onScan: jest.fn(),
    ...overrides,
  };
  return { props, rendering: render(<FoodItemInput {...props} />) };
}

describe('FoodItemInput · scanning (spec 2, FR-001)', () => {
  it('offers "Escanear" for this food', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(screen.getByRole('button', { name: t('mealForm.scan', { number: 2 }) }));
    expect(props.onScan).toHaveBeenCalledTimes(1);
  });

  it('shows that the name is being looked for', async () => {
    await setup({ resolving: true }).rendering;
    expect(screen.getByText(t('mealForm.searching'))).toBeOnTheScreen();
  });

  it('shows nothing about scanning when the form gives no way to scan', async () => {
    await setup({ onScan: undefined }).rendering;
    expect(screen.queryByRole('button', { name: t('mealForm.scan', { number: 2 }) })).toBeNull();
    expect(screen.queryByText(t('mealForm.searching'))).toBeNull();
  });
});

describe('FoodItemInput · product sheet (spec 2, FR-027)', () => {
  it('a linked food offers "Ver producto"', async () => {
    const onShowProduct = jest.fn();
    await setup({ onShowProduct }).rendering;
    await fireEvent.press(
      screen.getByRole('button', { name: t('mealForm.showProduct', { number: 2 }) }),
    );
    expect(onShowProduct).toHaveBeenCalledTimes(1);
  });

  it('a food without a code offers no product sheet', async () => {
    await setup().rendering;
    expect(
      screen.queryByRole('button', { name: t('mealForm.showProduct', { number: 2 }) }),
    ).toBeNull();
  });
});
