import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { OffProduct } from '@/domain/off-product';
import { t } from '@/i18n';

import { ProductScreen, type RefreshResult } from './index';

// Fictitious product, GS1 internal range (test/fixtures/off).
const CODE = '2000000000015';
const FULL: OffProduct = {
  barcode: CODE,
  productName: 'Plain yogurt',
  productNameEs: 'Yogur natural de prueba',
  brands: 'Marca Ficticia',
  quantity: '4 x 125 g',
  ingredientsText: 'Leche, fermentos lácticos',
  allergens: ['en:milk'],
  traces: ['en:nuts', 'en:some-unknown-thing'],
  fetchedAtUtc: Date.parse('2026-12-12T10:00:00Z'),
};
const EMPTY: OffProduct = {
  barcode: CODE,
  productName: null,
  productNameEs: null,
  brands: null,
  quantity: null,
  ingredientsText: null,
  allergens: null,
  traces: null,
  fetchedAtUtc: Date.parse('2026-12-12T10:00:00Z'),
};

function setup(overrides: Partial<Parameters<typeof ProductScreen>[0]> = {}) {
  const props = {
    barcode: CODE,
    userName: null,
    product: FULL,
    onRefresh: jest.fn(async (): Promise<RefreshResult> => ({ status: 'failed' })),
    onBack: jest.fn(),
    ...overrides,
  };
  return { props, rendering: render(<ProductScreen {...props} />) };
}

const refresh = () => fireEvent.press(screen.getByRole('button', { name: t('product.refresh') }));

describe('ProductScreen (FR-027, FR-028, FR-029)', () => {
  it('shows the code, my name, the Open Food Facts data and the attribution', async () => {
    await setup({ userName: 'Mi yogur' }).rendering;
    expect(screen.getByRole('header', { name: t('product.title') })).toBeOnTheScreen();
    for (const text of [
      CODE,
      'Mi yogur',
      'Yogur natural de prueba',
      'Plain yogurt',
      'Marca Ficticia',
      '4 x 125 g',
      'Leche, fermentos lácticos',
      t('allergen.milk'),
      `${t('allergen.nuts')}, some unknown thing`,
      t('product.attribution'),
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(t('product.attribution')).toBe('Datos de Open Food Facts (ODbL)');
  });

  it('says "Sin información" for every missing field and never "No contiene"', async () => {
    await setup({ product: EMPTY }).rendering;
    // name, brand, quantity, ingredients, allergens, traces
    expect(screen.getAllByText(t('product.noInformation'))).toHaveLength(6);
    expect(screen.queryByText(/no contiene/i)).toBeNull();
    expect(screen.queryByText(t('product.myName'))).toBeNull(); // no name of mine: not shown
  });

  it('tells an empty list from a missing one without claiming the product has none', async () => {
    await setup({ product: { ...FULL, allergens: [], traces: null } }).rendering;
    expect(screen.getByText(t('product.noneListed'))).toBeOnTheScreen();
    expect(screen.getByText(t('product.noInformation'))).toBeOnTheScreen();
    expect(t('product.noneListed')).not.toMatch(/no contiene/i);
  });

  it('"Actualizar datos" asks again and shows the new data', async () => {
    const onRefresh = jest.fn(async (): Promise<RefreshResult> => ({
      status: 'updated',
      product: { ...FULL, brands: 'Marca Nueva Ficticia' },
    }));
    await setup({ onRefresh }).rendering;
    await refresh();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Marca Nueva Ficticia')).toBeOnTheScreen();
    expect(screen.getByText(t('product.updated'))).toBeOnTheScreen();
  });

  it('shows that it is updating and cannot be pressed twice meanwhile', async () => {
    let finish: (value: RefreshResult) => void = () => undefined;
    const onRefresh = jest.fn(
      () =>
        new Promise<RefreshResult>((resolve) => {
          finish = resolve;
        }),
    );
    await setup({ onRefresh }).rendering;
    await refresh();
    expect(screen.getByText(t('mealForm.searching'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('product.refresh') })).toBeDisabled();
    await act(async () => finish({ status: 'failed' }));
    expect(screen.getByRole('button', { name: t('product.refresh') })).not.toBeDisabled();
  });

  it.each([
    ['disabled', 'product.refreshDisabled'],
    ['failed', 'product.refreshFailed'],
    ['not_found', 'product.refreshNotFound'],
  ] as const)('when the update is %s it says so and keeps the data', async (status, key) => {
    await setup({ onRefresh: jest.fn(async (): Promise<RefreshResult> => ({ status })) }).rendering;
    await refresh();
    expect(screen.getByRole('alert')).toHaveTextContent(t(key));
    expect(screen.getByText('Marca Ficticia')).toBeOnTheScreen();
  });

  it('a code without Open Food Facts data shows that, my name and the update', async () => {
    await setup({ product: null, userName: 'Ñoquis de prueba' }).rendering;
    expect(screen.getByText(t('product.noData'))).toBeOnTheScreen();
    expect(screen.getByText('Ñoquis de prueba')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('product.refresh') })).toBeOnTheScreen();
    expect(screen.queryByText(t('product.attribution'))).toBeNull();
  });

  it('goes back', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(screen.getByRole('button', { name: t('product.back') }));
    expect(props.onBack).toHaveBeenCalledTimes(1);
  });
});
