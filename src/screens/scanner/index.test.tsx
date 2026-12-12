import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, PermissionsAndroid, Vibration } from 'react-native';

import { t } from '@/i18n';

import { ScannerScreen } from './index';

// The native view does not exist in Node: a stand-in exposes its props (contracts/scanner.md).
type ViewProps = {
  active: boolean;
  onBarcode?: (event: { nativeEvent: { text: string; format: string } }) => void;
  onError?: (event: { nativeEvent: { code: string } }) => void;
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

const CODE = '2000000000015'; // fictitious, GS1 internal range

function mockPermission(checked: boolean, answer: 'granted' | 'denied' | 'never_ask_again') {
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(checked);
  return jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(answer);
}

function setup() {
  const props = { onCode: jest.fn(), onTypeCode: jest.fn(), onCancel: jest.fn() };
  return { props, rendering: render(<ScannerScreen {...props} />) };
}

const vibrate = () => jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);

beforeEach(() => {
  lastView = null;
  jest.restoreAllMocks();
  jest.clearAllMocks(); // a re-spied method keeps its mock: start every test with no calls
});

describe('ScannerScreen (FR-002, FR-003, FR-006, FR-007)', () => {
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

  it('on a valid code: vibrates, stops reading and returns the normalized code', async () => {
    mockPermission(true, 'granted');
    const vibration = vibrate();
    const { props, rendering } = setup();
    await rendering;
    await screen.findByTestId('scanner-view');

    // The same code in two valid reads in a row confirms it (FR-003).
    for (let i = 0; i < 2; i += 1) {
      await act(async () =>
        lastView?.onBarcode?.({ nativeEvent: { text: '200000000011', format: 'UPC_A' } }),
      );
    }
    expect(vibration).toHaveBeenCalledTimes(1);
    expect(lastView?.active).toBe(false);
    expect(props.onCode).toHaveBeenCalledWith('0200000000011');

    // One read per opening: a second code is ignored.
    await act(async () => lastView?.onBarcode?.({ nativeEvent: { text: CODE, format: 'EAN_13' } }));
    expect(props.onCode).toHaveBeenCalledTimes(1);
  });

  it('does not accept a code read only once: a misread can pass the check digit (FR-003)', async () => {
    mockPermission(true, 'granted');
    const vibration = vibrate();
    const { props, rendering } = setup();
    await rendering;
    await screen.findByTestId('scanner-view');
    const read = (text: string) =>
      act(async () => lastView?.onBarcode?.({ nativeEvent: { text, format: 'EAN_13' } }));

    await read(CODE);
    expect(props.onCode).not.toHaveBeenCalled();
    expect(vibration).not.toHaveBeenCalled();
    expect(lastView?.active).toBe(true);

    // A different valid code (fictitious, valid check digit) replaces the candidate.
    await read('2000000000022');
    expect(props.onCode).not.toHaveBeenCalled();
    await read(CODE);
    expect(props.onCode).not.toHaveBeenCalled();

    await read(CODE);
    expect(props.onCode).toHaveBeenCalledWith(CODE);
    expect(props.onCode).toHaveBeenCalledTimes(1);
    expect(vibration).toHaveBeenCalledTimes(1);
    expect(lastView?.active).toBe(false);
  });

  it('ignores a wrong check digit or another format and keeps reading', async () => {
    mockPermission(true, 'granted');
    const vibration = vibrate();
    const { props, rendering } = setup();
    await rendering;
    await screen.findByTestId('scanner-view');

    await act(async () =>
      lastView?.onBarcode?.({ nativeEvent: { text: '2000000000016', format: 'EAN_13' } }),
    );
    await act(async () =>
      lastView?.onBarcode?.({ nativeEvent: { text: 'ABC-123', format: 'CODE_128' } }),
    );
    expect(props.onCode).not.toHaveBeenCalled();
    expect(vibration).not.toHaveBeenCalled();
    expect(lastView?.active).toBe(true);
  });

  it.each(['denied', 'never_ask_again'] as const)(
    'when the permission is %s: reason, Android settings and typing the code',
    async (answer) => {
      mockPermission(false, answer);
      const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
      const { props, rendering } = setup();
      await rendering;
      await fireEvent.press(await screen.findByRole('button', { name: t('scanner.allowCamera') }));

      expect(await screen.findByText(t('scanner.permissionDenied'))).toBeOnTheScreen();
      expect(screen.queryByTestId('scanner-view')).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: t('scanner.openSettings') }));
      expect(openSettings).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByRole('button', { name: t('scanner.typeCode') }));
      expect(props.onTypeCode).toHaveBeenCalledTimes(1);
    },
  );

  it('always offers typing the code, also with the camera on', async () => {
    mockPermission(true, 'granted');
    const { props, rendering } = setup();
    await rendering;
    await screen.findByTestId('scanner-view');
    await fireEvent.press(screen.getByRole('button', { name: t('scanner.typeCode') }));
    expect(props.onTypeCode).toHaveBeenCalledTimes(1);
  });

  it('says so when the camera cannot be used', async () => {
    mockPermission(true, 'granted');
    await setup().rendering;
    await screen.findByTestId('scanner-view');
    await act(async () => lastView?.onError?.({ nativeEvent: { code: 'camera_unavailable' } }));
    expect(screen.getByRole('alert')).toHaveTextContent(t('scanner.cameraUnavailable'));
    expect(screen.getByRole('button', { name: t('scanner.typeCode') })).toBeOnTheScreen();
  });

  it('can be closed without a code', async () => {
    mockPermission(true, 'granted');
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(await screen.findByRole('button', { name: t('scanner.cancel') }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onCode).not.toHaveBeenCalled();
  });
});
