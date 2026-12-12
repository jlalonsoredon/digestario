import { useEffect, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  PermissionsAndroid,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { type BarcodeFormat, normalizeScanned } from '@/domain/barcode';
import { t } from '@/i18n';

import { type BarcodeEvent, BarcodeScannerView } from '../../../modules/barcode-scanner';

interface Props {
  /** Receives the normalized code of the one read of this opening (FR-003). */
  onCode: (code: string) => void;
  onTypeCode: () => void;
  onCancel: () => void;
}

type Permission = 'checking' | 'ask' | 'granted' | 'denied';

const FORMATS: readonly string[] = ['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E'];
const CAMERA = PermissionsAndroid.PERMISSIONS.CAMERA;

/** Camera permission, then the on-device reader (contracts/scanner.md, research R7). */
export function ScannerScreen({ onCode, onTypeCode, onCancel }: Props) {
  const [permission, setPermission] = useState<Permission>('checking');
  const [active, setActive] = useState(true);
  const [cameraError, setCameraError] = useState(false);
  const done = useRef(false);
  const candidate = useRef<string | null>(null);

  useEffect(() => {
    let current = true;
    const read = () =>
      PermissionsAndroid.check(CAMERA)
        .catch(() => false)
        .then((granted) => {
          if (!current) return;
          setPermission((now) => (granted ? 'granted' : now === 'checking' ? 'ask' : now));
        });
    void read();
    // Coming back from Android settings with the permission given shows the camera.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void read();
    });
    return () => {
      current = false;
      subscription.remove();
    };
  }, []);

  async function ask() {
    const answer = await PermissionsAndroid.request(CAMERA, {
      title: t('scanner.title'),
      message: t('scanner.permissionWhy'),
      buttonPositive: t('scanner.allowCamera'),
    }).catch(() => PermissionsAndroid.RESULTS.DENIED);
    setPermission(answer === PermissionsAndroid.RESULTS.GRANTED ? 'granted' : 'denied');
  }

  function read({ text, format }: BarcodeEvent) {
    if (done.current || !FORMATS.includes(format)) return;
    const code = normalizeScanned(format as BarcodeFormat, text);
    if (code === null) return; // keep reading (FR-002)
    // A misread can pass the check digit: accept only the same code twice in a row (FR-003).
    if (candidate.current !== code) {
      candidate.current = code;
      return;
    }
    done.current = true;
    setActive(false);
    Vibration.vibrate(50);
    onCode(code);
  }

  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('scanner.title')}
      </Text>

      {permission === 'ask' && (
        <View style={styles.block}>
          <Text style={styles.body}>{t('scanner.permissionWhy')}</Text>
          <PrimaryButton label={t('scanner.allowCamera')} onPress={() => void ask()} />
        </View>
      )}

      {permission === 'denied' && (
        <View style={styles.block}>
          <Text style={styles.body}>{t('scanner.permissionDenied')}</Text>
          <SecondaryButton
            label={t('scanner.openSettings')}
            onPress={() => void Linking.openSettings()}
          />
        </View>
      )}

      {permission === 'granted' && !cameraError && (
        <View style={styles.camera}>
          <BarcodeScannerView
            style={StyleSheet.absoluteFill}
            active={active}
            onBarcode={(event) => read(event.nativeEvent)}
            onError={() => setCameraError(true)}
          />
          <Text style={styles.hint}>{t('scanner.hint')}</Text>
        </View>
      )}

      {cameraError && (
        <Text accessibilityRole="alert" style={styles.error}>
          {t('scanner.cameraUnavailable')}
        </Text>
      )}

      <View style={styles.actions}>
        <SecondaryButton label={t('scanner.cancel')} onPress={onCancel} />
        <SecondaryButton label={t('scanner.typeCode')} onPress={onTypeCode} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, gap: 16 },
  title: { fontSize: 22, fontWeight: '600' },
  block: { gap: 16, alignItems: 'flex-start' },
  body: { fontSize: 17, lineHeight: 24 },
  camera: { flex: 1, borderRadius: 12, overflow: 'hidden', justifyContent: 'flex-end' },
  hint: {
    color: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.55)',
    fontSize: 16,
    padding: 12,
    textAlign: 'center',
  },
  error: { color: '#B3261E', fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
});
