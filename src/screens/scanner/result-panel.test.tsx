import { fireEvent, render, screen } from '@testing-library/react-native';

import type { OffProduct } from '@/domain/off-product';
import { t } from '@/i18n';
import type { ScanOutcome } from '@/services/scan-lookup';

import { ResultPanel } from './result-panel';

// The sliding sheet is tested on its own: a stand-in shows header and content (research R9).
let dismiss: (() => void) | null = null;
jest.mock('@/components/bottom-sheet', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    BottomSheet: (props: { header: unknown; onDismiss: () => void; children: unknown }) => {
      dismiss = props.onDismiss;
      return createElement(
        View,
        { testID: 'result-sheet' },
        props.header as never,
        props.children as never,
      );
    },
  };
});

// Fictitious product in the GS1 internal range (CLAUDE.md rule 7).
const CODE = '2000000000015';
const PRODUCT: OffProduct = {
  barcode: CODE,
  productName: 'Plain yogurt',
  productNameEs: 'Yogur natural de prueba',
  brands: 'Marca Ficticia',
  quantity: '125 g',
  ingredientsText: 'Leche, fermentos',
  allergens: ['en:milk'],
  traces: [],
  fetchedAtUtc: Date.parse('2026-12-12T10:00:00Z'),
};
const EMPTY: OffProduct = {
  ...PRODUCT,
  brands: null,
  quantity: null,
  ingredientsText: null,
  allergens: null,
  traces: null,
};

function setup(outcome: ScanOutcome | null) {
  const props = {
    code: CODE,
    outcome,
    onAdd: jest.fn(),
    onRescan: jest.fn(),
    onRetry: jest.fn(),
    onTypeCode: jest.fn(),
  };
  return { props, rendering: render(<ResultPanel {...props} />) };
}

const button = (key: Parameters<typeof t>[0]) => screen.queryByRole('button', { name: t(key) });

beforeEach(() => {
  dismiss = null;
});

describe('ResultPanel (spec 2 US7, FR-036, FR-037)', () => {
  it('while looking up: the code and "Buscando…", nothing to add yet', async () => {
    await setup(null).rendering;
    expect(screen.getByTestId('result-sheet')).toBeOnTheScreen();
    expect(screen.getByText(CODE)).toBeOnTheScreen();
    expect(screen.getByText(t('panel.searching'))).toBeOnTheScreen();
    expect(button('panel.add')).toBeNull();
    expect(button('panel.addWithoutName')).toBeNull();
  });

  it('found: name, brand, quantity, code and attribution; add or scan again', async () => {
    const { props, rendering } = setup({
      kind: 'found',
      name: 'Yogur natural de prueba',
      product: PRODUCT,
    });
    await rendering;
    expect(screen.getByText('Yogur natural de prueba')).toBeOnTheScreen();
    expect(screen.getByText('Marca Ficticia')).toBeOnTheScreen();
    expect(screen.getByText('125 g')).toBeOnTheScreen();
    expect(screen.getByText(CODE)).toBeOnTheScreen();
    expect(screen.getByText(t('product.attribution'))).toBeOnTheScreen();
    expect(screen.queryByRole('image')).toBeNull(); // no picture, no score

    await fireEvent.press(button('panel.add')!);
    expect(props.onAdd).toHaveBeenCalledWith('Yogur natural de prueba');
    await fireEvent.press(button('panel.rescan')!);
    expect(props.onRescan).toHaveBeenCalledTimes(1);
    expect(button('panel.addWithoutName')).toBeNull();
  });

  it('slid up, it is the full sheet: ingredients, allergens and traces', async () => {
    await setup({ kind: 'found', name: 'Yogur natural de prueba', product: PRODUCT }).rendering;
    expect(screen.getByText(t('product.ingredients'))).toBeOnTheScreen();
    expect(screen.getByText('Leche, fermentos')).toBeOnTheScreen();
    expect(screen.getByText(t('allergen.milk'))).toBeOnTheScreen();
    expect(screen.getByText(t('product.noneListed'))).toBeOnTheScreen();
  });

  it('missing data says "Sin información", never "No contiene"', async () => {
    await setup({ kind: 'found', name: 'Yogur natural de prueba', product: EMPTY }).rendering;
    expect(screen.getAllByText(t('product.noInformation')).length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText(/no contiene/i)).toBeNull();
  });

  it('a product without any name can still be added, with no name', async () => {
    const { props, rendering } = setup({
      kind: 'found',
      name: null,
      product: { ...PRODUCT, productName: null, productNameEs: null },
    });
    await rendering;
    expect(screen.getByText(t('panel.noName'))).toBeOnTheScreen();
    await fireEvent.press(button('panel.add')!);
    expect(props.onAdd).toHaveBeenCalledWith(null);
  });

  it('my name is the title, with the saved product data', async () => {
    const { props, rendering } = setup({ kind: 'mine', name: 'Mi yogur', product: PRODUCT });
    await rendering;
    expect(screen.getByText('Mi yogur')).toBeOnTheScreen();
    expect(screen.getByText('Marca Ficticia')).toBeOnTheScreen();
    await fireEvent.press(button('panel.add')!);
    expect(props.onAdd).toHaveBeenCalledWith('Mi yogur');
  });

  it('my name without a saved product: no Open Food Facts data or attribution', async () => {
    await setup({ kind: 'mine', name: 'Mi yogur', product: null }).rendering;
    expect(screen.getByText('Mi yogur')).toBeOnTheScreen();
    expect(screen.getByText(CODE)).toBeOnTheScreen();
    expect(screen.queryByText(t('product.attribution'))).toBeNull();
  });

  it('not found: the code to check against the package; scan again, add without name or type it', async () => {
    const { props, rendering } = setup({ kind: 'not_found' });
    await rendering;
    expect(screen.getByText(t('panel.notFound'))).toBeOnTheScreen();
    expect(screen.getByText(CODE)).toBeOnTheScreen();
    expect(screen.getByText(t('panel.checkCode'))).toBeOnTheScreen();

    await fireEvent.press(button('panel.rescan')!);
    expect(props.onRescan).toHaveBeenCalledTimes(1);
    await fireEvent.press(button('panel.addWithoutName')!);
    expect(props.onAdd).toHaveBeenCalledWith(null);
    await fireEvent.press(button('scanner.typeCode')!);
    expect(props.onTypeCode).toHaveBeenCalledTimes(1);
    expect(button('panel.add')).toBeNull();
  });

  it.each([
    ['network', 'panel.failedNetwork'],
    ['timeout', 'panel.failedTimeout'],
    ['server', 'panel.failedServer'],
  ] as const)(
    'failed (%s): the reason; retry, add without name or scan again',
    async (reason, key) => {
      const { props, rendering } = setup({ kind: 'failed', reason });
      await rendering;
      expect(screen.getByText(t(key))).toBeOnTheScreen();
      expect(screen.getByText(CODE)).toBeOnTheScreen();
      await fireEvent.press(button('panel.retry')!);
      expect(props.onRetry).toHaveBeenCalledTimes(1);
      await fireEvent.press(button('panel.addWithoutName')!);
      expect(props.onAdd).toHaveBeenCalledWith(null);
      expect(button('panel.rescan')).toBeOnTheScreen();
    },
  );

  it('lookups disabled: says so; add without name or scan again', async () => {
    const { props, rendering } = setup({ kind: 'disabled' });
    await rendering;
    expect(screen.getByText(t('panel.disabled'))).toBeOnTheScreen();
    expect(screen.getByText(CODE)).toBeOnTheScreen();
    await fireEvent.press(button('panel.addWithoutName')!);
    expect(props.onAdd).toHaveBeenCalledWith(null);
    expect(button('panel.rescan')).toBeOnTheScreen();
    expect(button('panel.retry')).toBeNull();
  });

  it('closing it by sliding down is "Volver a escanear" (FR-038)', async () => {
    const { props, rendering } = setup({ kind: 'not_found' });
    await rendering;
    dismiss?.();
    expect(props.onRescan).toHaveBeenCalledTimes(1);
  });
});

describe('ResultPanel · where the product goes (spec 3, FR-022, research R8)', () => {
  const found: ScanOutcome = { kind: 'found', name: 'Yogur natural de prueba', product: PRODUCT };

  it.each([
    ['meal', 'panel.add'],
    ['recipe', 'panel.addToRecipe'],
    ['dish', 'panel.addToDish'],
  ] as const)('target "%s" offers %s', async (target, key) => {
    const props = {
      code: CODE,
      outcome: found,
      onAdd: jest.fn(),
      onRescan: jest.fn(),
      onRetry: jest.fn(),
      onTypeCode: jest.fn(),
      target,
    };
    await render(<ResultPanel {...props} />);
    await fireEvent.press(button(key)!);
    expect(props.onAdd).toHaveBeenCalledWith('Yogur natural de prueba');
  });

  it('without a target it adds to the meal, as in spec 2', async () => {
    await setup(found).rendering;
    expect(button('panel.add')).not.toBeNull();
    expect(button('panel.addToRecipe')).toBeNull();
  });
});
