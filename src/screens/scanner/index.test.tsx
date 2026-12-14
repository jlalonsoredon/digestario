import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, PermissionsAndroid, Vibration } from 'react-native';

import { t, type TextKey } from '@/i18n';
import type { ScanOutcome } from '@/services/scan-lookup';

import { ScannerScreen } from './index';

// The native view does not exist in Node: a stand-in exposes its props (contracts/scanner.md).
type ViewProps = {
  active: boolean;
  torch: boolean;
  onBarcode?: (event: { nativeEvent: { text: string; format: string } }) => void;
  onError?: (event: { nativeEvent: { code: string } }) => void;
  onReady?: (event: { nativeEvent: { hasFlash: boolean } }) => void;
};
let lastView: ViewProps | null = null;
jest.mock('../../../modules/barcode-scanner', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    BarcodeScannerView: (props: ViewProps) => {
      lastView = props;
      return createElement(View, { testID: 'scanner-view' });
    },
  };
});

// The sliding sheet is tested on its own: a stand-in shows header and content (research R9).
let dismissSheet: (() => void) | null = null;
jest.mock('@/components/bottom-sheet', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    BottomSheet: (props: { header: unknown; onDismiss: () => void; children: unknown }) => {
      dismissSheet = props.onDismiss;
      return createElement(
        View,
        { testID: 'result-sheet' },
        props.header as never,
        props.children as never,
      );
    },
  };
});

// Fictitious codes with a valid check digit (GS1 internal range).
const CODE = '2000000000015';
const OTHER = '2000000000022';
const FOUND: ScanOutcome = {
  kind: 'found',
  name: 'Yogur natural de prueba',
  product: {
    barcode: CODE,
    productName: null,
    productNameEs: 'Yogur natural de prueba',
    brands: null,
    quantity: null,
    ingredientsText: null,
    allergens: null,
    traces: null,
    fetchedAtUtc: 0,
  },
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function mockPermission(checked: boolean, answer: 'granted' | 'denied' | 'never_ask_again') {
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(checked);
  return jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(answer);
}

function setup(lookup: (code: string) => Promise<ScanOutcome> = async () => FOUND) {
  const props = { lookup: jest.fn(lookup), onAdd: jest.fn(), onCancel: jest.fn() };
  return { props, rendering: render(<ScannerScreen {...props} />) };
}

async function openCamera(lookup?: (code: string) => Promise<ScanOutcome>) {
  mockPermission(true, 'granted');
  const result = setup(lookup);
  await result.rendering;
  await screen.findByTestId('scanner-view');
  return result;
}

const read = (text: string, format = 'EAN_13') =>
  act(async () => lastView?.onBarcode?.({ nativeEvent: { text, format } }));
/** The same code twice in a row: one confirmed read (FR-003). */
const readTwice = async (text: string, format = 'EAN_13') => {
  await read(text, format);
  await read(text, format);
};
const button = (key: TextKey) => screen.queryByRole('button', { name: t(key) });
const vibrate = () => jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);

beforeEach(() => {
  lastView = null;
  dismissSheet = null;
  jest.restoreAllMocks();
  jest.clearAllMocks(); // a re-spied method keeps its mock: start every test with no calls
});

afterEach(() => {
  jest.useRealTimers();
});

describe('ScannerScreen: permission and reading (FR-002, FR-003, FR-006)', () => {
  it('explains the camera use before asking for the permission', async () => {
    const request = mockPermission(false, 'granted');
    await setup().rendering;
    expect(await screen.findByText(t('scanner.permissionWhy'))).toBeOnTheScreen();
    expect(request).not.toHaveBeenCalled();
    expect(screen.queryByTestId('scanner-view')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: t('scanner.allowCamera') }));
    expect(request).toHaveBeenCalledWith(PermissionsAndroid.PERMISSIONS.CAMERA, expect.anything());
    expect(await screen.findByTestId('scanner-view')).toBeOnTheScreen();
  });

  it('shows the camera straight away when the permission is already granted', async () => {
    const request = mockPermission(true, 'granted');
    await setup().rendering;
    expect(await screen.findByTestId('scanner-view')).toBeOnTheScreen();
    expect(lastView?.active).toBe(true);
    expect(request).not.toHaveBeenCalled();
  });

  it('on a confirmed read: vibrates, pauses reading and looks up the normalized code', async () => {
    const vibration = vibrate();
    const { props } = await openCamera();

    await readTwice('200000000011', 'UPC_A');
    expect(vibration).toHaveBeenCalledTimes(1);
    expect(lastView?.active).toBe(false);
    expect(props.lookup).toHaveBeenCalledWith('0200000000011');
    expect(screen.getByTestId('result-sheet')).toBeOnTheScreen();

    // One read per panel: another code is ignored while it is open.
    await readTwice(CODE);
    expect(props.lookup).toHaveBeenCalledTimes(1);
  });

  it('does not accept a code read only once: a misread can pass the check digit', async () => {
    const vibration = vibrate();
    const { props } = await openCamera();

    await read(CODE);
    expect(props.lookup).not.toHaveBeenCalled();
    expect(vibration).not.toHaveBeenCalled();
    expect(lastView?.active).toBe(true);

    // A different valid code replaces the candidate.
    await read(OTHER);
    await read(CODE);
    expect(props.lookup).not.toHaveBeenCalled();

    await read(CODE);
    expect(props.lookup).toHaveBeenCalledWith(CODE);
    expect(props.lookup).toHaveBeenCalledTimes(1);
    expect(vibration).toHaveBeenCalledTimes(1);
  });

  it('ignores a wrong check digit or another format and keeps reading', async () => {
    const vibration = vibrate();
    const { props } = await openCamera();
    await readTwice('2000000000016');
    await readTwice('ABC-123', 'CODE_128');
    expect(props.lookup).not.toHaveBeenCalled();
    expect(vibration).not.toHaveBeenCalled();
    expect(lastView?.active).toBe(true);
  });

  it.each(['denied', 'never_ask_again'] as const)(
    'when the permission is %s: reason, Android settings and typing the code from the start',
    async (answer) => {
      mockPermission(false, answer);
      const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
      await setup().rendering;
      await fireEvent.press(await screen.findByRole('button', { name: t('scanner.allowCamera') }));

      expect(await screen.findByText(t('scanner.permissionDenied'))).toBeOnTheScreen();
      expect(screen.queryByTestId('scanner-view')).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: t('scanner.openSettings') }));
      expect(openSettings).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByRole('button', { name: t('scanner.typeCode') }));
      expect(screen.getByRole('header', { name: t('manualEntry.title') })).toBeOnTheScreen();
    },
  );

  it('says so when the camera cannot be used, with typing the code', async () => {
    await openCamera();
    await act(async () => lastView?.onError?.({ nativeEvent: { code: 'camera_unavailable' } }));
    expect(screen.getByRole('alert')).toHaveTextContent(t('scanner.cameraUnavailable'));
    expect(button('scanner.typeCode')).toBeOnTheScreen();
  });

  it('"Cancelar" leaves without adding anything (FR-039)', async () => {
    const { props } = await openCamera();
    await fireEvent.press(screen.getByRole('button', { name: t('scanner.cancel') }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onAdd).not.toHaveBeenCalled();
  });
});

describe('ScannerScreen: full screen, torch and typing the code (US7, FR-007, FR-034, FR-035)', () => {
  it('shows a guide frame over the camera', async () => {
    await openCamera();
    expect(screen.getByTestId('scanner-frame')).toBeOnTheScreen();
  });

  it('shows the torch only when the phone has a flash; it starts off and switches', async () => {
    await openCamera();
    expect(lastView?.torch).toBe(false);
    expect(button('scanner.torchOn')).toBeNull();

    await act(async () => lastView?.onReady?.({ nativeEvent: { hasFlash: true } }));
    await fireEvent.press(button('scanner.torchOn')!);
    expect(lastView?.torch).toBe(true);
    await fireEvent.press(button('scanner.torchOff')!);
    expect(lastView?.torch).toBe(false);
  });

  it('a phone without a flash gets no torch button', async () => {
    await openCamera();
    await act(async () => lastView?.onReady?.({ nativeEvent: { hasFlash: false } }));
    expect(button('scanner.torchOn')).toBeNull();
    expect(button('scanner.torchOff')).toBeNull();
  });

  it('offers typing the code only after 10 seconds without a read', async () => {
    jest.useFakeTimers();
    await openCamera();
    expect(button('scanner.typeCode')).toBeNull();

    await act(async () => jest.advanceTimersByTime(9_900));
    expect(button('scanner.typeCode')).toBeNull();
    await act(async () => jest.advanceTimersByTime(200));
    expect(button('scanner.typeCode')).toBeOnTheScreen();
  });

  it('a typed code opens the panel like a scanned one (FR-009)', async () => {
    jest.useFakeTimers();
    const { props } = await openCamera();
    await act(async () => jest.advanceTimersByTime(10_000));
    await fireEvent.press(button('scanner.typeCode')!);

    await fireEvent.changeText(screen.getByLabelText(t('manualEntry.field')), CODE);
    await fireEvent.press(screen.getByRole('button', { name: t('manualEntry.use') }));
    expect(props.lookup).toHaveBeenCalledWith(CODE);
    expect(await screen.findByTestId('result-sheet')).toBeOnTheScreen();
    expect(screen.getByText('Yogur natural de prueba')).toBeOnTheScreen();
  });
});

describe('ScannerScreen: result panel (US7, FR-022, FR-036, FR-038, FR-039)', () => {
  it('shows "Buscando…" and then the result', async () => {
    const answer = deferred<ScanOutcome>();
    await openCamera(() => answer.promise);
    await readTwice(CODE);
    expect(screen.getByText(t('panel.searching'))).toBeOnTheScreen();

    await act(async () => answer.resolve(FOUND));
    expect(screen.queryByText(t('panel.searching'))).toBeNull();
    expect(screen.getByText('Yogur natural de prueba')).toBeOnTheScreen();
  });

  it('"Añadir a la toma" hands back the code and the name', async () => {
    const { props } = await openCamera();
    await readTwice(CODE);
    await fireEvent.press(button('panel.add')!);
    expect(props.onAdd).toHaveBeenCalledWith({ code: CODE, name: 'Yogur natural de prueba' });
  });

  it('"Añadir sin nombre" hands back only the code', async () => {
    const { props } = await openCamera(async () => ({ kind: 'not_found' }));
    await readTwice(CODE);
    await fireEvent.press(button('panel.addWithoutName')!);
    expect(props.onAdd).toHaveBeenCalledWith({ code: CODE, name: null });
  });

  it('"Volver a escanear" closes the panel and reads again', async () => {
    const { props } = await openCamera(async () => ({ kind: 'not_found' }));
    await readTwice(CODE);
    await fireEvent.press(button('panel.rescan')!);
    expect(screen.queryByTestId('result-sheet')).toBeNull();
    expect(lastView?.active).toBe(true);

    await readTwice(OTHER);
    expect(props.lookup).toHaveBeenLastCalledWith(OTHER);
  });

  it('sliding the panel down is "Volver a escanear"', async () => {
    await openCamera(async () => ({ kind: 'not_found' }));
    await readTwice(CODE);
    await act(async () => dismissSheet?.());
    expect(screen.queryByTestId('result-sheet')).toBeNull();
    expect(lastView?.active).toBe(true);
  });

  it('an answer that arrives after "Volver a escanear" opens nothing', async () => {
    const answer = deferred<ScanOutcome>();
    const { props } = await openCamera(() => answer.promise);
    await readTwice(CODE);
    await act(async () => dismissSheet?.());

    await act(async () => answer.resolve(FOUND));
    expect(screen.queryByTestId('result-sheet')).toBeNull();
    expect(props.onAdd).not.toHaveBeenCalled();
  });

  it('"Reintentar" asks again for the same code', async () => {
    const { props } = await openCamera(async () => ({ kind: 'failed', reason: 'network' }));
    await readTwice(CODE);
    await fireEvent.press(button('panel.retry')!);
    expect(props.lookup).toHaveBeenCalledTimes(2);
    expect(props.lookup).toHaveBeenLastCalledWith(CODE);
  });

  it('a lookup that throws is shown as a failure', async () => {
    await openCamera(async () => {
      throw new Error('unexpected');
    });
    await readTwice(CODE);
    expect(screen.getByText(t('panel.failedNetwork'))).toBeOnTheScreen();
  });

  it('"Escribir el código" in the not-found panel opens typing', async () => {
    await openCamera(async () => ({ kind: 'not_found' }));
    await readTwice(CODE);
    await fireEvent.press(button('scanner.typeCode')!);
    expect(screen.getByRole('header', { name: t('manualEntry.title') })).toBeOnTheScreen();
  });
});

describe('ScannerScreen · target (spec 3, FR-022)', () => {
  it('opened for a recipe offers "Añadir a la receta" and hands back the code and name', async () => {
    mockPermission(true, 'granted');
    const props = {
      lookup: jest.fn(async () => FOUND),
      onAdd: jest.fn(),
      onCancel: jest.fn(),
      target: 'recipe' as const,
    };
    await render(<ScannerScreen {...props} />);
    await screen.findByTestId('scanner-view');
    await readTwice(CODE);
    await fireEvent.press(button('panel.addToRecipe')!);
    expect(props.onAdd).toHaveBeenCalledWith({ code: CODE, name: 'Yogur natural de prueba' });
  });
});
