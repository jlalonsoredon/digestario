import { useEffect, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  PermissionsAndroid,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { type BarcodeFormat, normalizeScanned } from '@/domain/barcode';
import { t } from '@/i18n';
import type { ScanOutcome } from '@/services/scan-lookup';
import type { ScanAnswer, ScanTarget } from '@/services/scan-result';

import { type BarcodeEvent, BarcodeScannerView } from '../../../modules/barcode-scanner';
import { ManualEntryScreen } from './manual-entry';
import { ResultPanel } from './result-panel';

interface Props {
  /** Looks the code up for the panel: one attempt per call (contracts/scanner.md). */
  lookup: (code: string) => Promise<ScanOutcome>;
  /** "Añadir a la toma" or "Añadir sin nombre" (FR-039). */
  onAdd: (answer: ScanAnswer) => void;
  onCancel: () => void;
  /** Safe-area insets of the full-screen camera; 0 in tests. */
  insets?: { top: number; bottom: number };
  /** Where the product goes (spec 3, FR-022). */
  target?: ScanTarget;
}

type Permission = 'checking' | 'ask' | 'granted' | 'denied';
type Panel = { code: string; outcome: ScanOutcome | null };

const FORMATS: readonly string[] = ['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E'];
const CAMERA = PermissionsAndroid.PERMISSIONS.CAMERA;
/** Without a read for this long, typing the code is offered (FR-007). */
const TYPE_CODE_AFTER_MS = 10_000;

/**
 * Full-screen camera with the result in a panel (spec 2, US7): permission, on-device reading,
 * torch, lookup and the choice of adding the product to the meal (contracts/scanner.md).
 */
export function ScannerScreen({
  lookup,
  onAdd,
  onCancel,
  insets = { top: 0, bottom: 0 },
  target,
}: Props) {
  const [permission, setPermission] = useState<Permission>('checking');
  const [cameraError, setCameraError] = useState(false);
  const [typing, setTyping] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [hasFlash, setHasFlash] = useState(false);
  const [torch, setTorch] = useState(false);
  const [late, setLate] = useState(false);
  const candidate = useRef<string | null>(null);
  const attempt = useRef(0);
  const open = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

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

  const reading = permission === 'granted' && !cameraError && !typing && panel === null;
  useEffect(() => {
    if (!reading || late) return;
    const timer = setTimeout(() => setLate(true), TYPE_CODE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [reading, late]);

  async function ask() {
    const answer = await PermissionsAndroid.request(CAMERA, {
      title: t('scanner.title'),
      message: t('scanner.permissionWhy'),
      buttonPositive: t('scanner.allowCamera'),
    }).catch(() => PermissionsAndroid.RESULTS.DENIED);
    setPermission(answer === PermissionsAndroid.RESULTS.GRANTED ? 'granted' : 'denied');
  }

  function read({ text, format }: BarcodeEvent) {
    if (open.current || !FORMATS.includes(format)) return;
    const code = normalizeScanned(format as BarcodeFormat, text);
    if (code === null) return; // keep reading (FR-002)
    // A misread can pass the check digit: accept only the same code twice in a row (FR-003).
    if (candidate.current !== code) {
      candidate.current = code;
      return;
    }
    Vibration.vibrate(50);
    void show(code);
  }

  /** Opens the panel for a code and looks it up; a stale answer is dropped (FR-022). */
  async function show(code: string) {
    open.current = true;
    attempt.current += 1;
    const mine = attempt.current;
    setPanel({ code, outcome: null });
    let outcome: ScanOutcome;
    try {
      outcome = await lookup(code);
    } catch {
      outcome = { kind: 'failed', reason: 'network' };
    }
    if (mounted.current && attempt.current === mine) setPanel({ code, outcome });
  }

  function closePanel() {
    attempt.current += 1;
    open.current = false;
    candidate.current = null;
    setPanel(null);
  }

  function startTyping() {
    closePanel();
    setTyping(true);
  }

  if (typing) {
    return (
      <View style={[styles.typing, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <ManualEntryScreen
          onCode={(code) => {
            setTyping(false);
            void show(code);
          }}
          onBack={() => setTyping(false)}
        />
      </View>
    );
  }

  if (permission !== 'granted' || cameraError) {
    return (
      <View
        style={[styles.screen, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}
      >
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

        {cameraError && (
          <Text accessibilityRole="alert" style={styles.error}>
            {t('scanner.cameraUnavailable')}
          </Text>
        )}

        <View style={styles.actions}>
          <SecondaryButton label={t('scanner.cancel')} onPress={onCancel} />
          {permission !== 'checking' && (
            <SecondaryButton label={t('scanner.typeCode')} onPress={startTyping} />
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.camera}>
      <BarcodeScannerView
        style={StyleSheet.absoluteFill}
        active={panel === null}
        torch={torch}
        onBarcode={(event) => read(event.nativeEvent)}
        onError={() => setCameraError(true)}
        onReady={(event) => setHasFlash(event.nativeEvent.hasFlash)}
      />

      <View pointerEvents="none" style={styles.frameArea}>
        <View testID="scanner-frame" style={styles.frame} />
      </View>

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        {hasFlash ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(torch ? 'scanner.torchOff' : 'scanner.torchOn')}
            accessibilityState={{ checked: torch }}
            onPress={() => setTorch((on) => !on)}
            style={[styles.round, torch && styles.roundOn]}
          >
            <Text style={styles.icon}>{torch ? '🔦' : '💡'}</Text>
          </Pressable>
        ) : (
          <View />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('scanner.cancel')}
          onPress={onCancel}
          style={styles.round}
        >
          <Text style={styles.icon}>✕</Text>
        </Pressable>
      </View>

      {late && panel === null && (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 24 }]}>
          <PrimaryButton label={t('scanner.typeCode')} onPress={startTyping} />
        </View>
      )}

      {panel !== null && (
        <ResultPanel
          code={panel.code}
          outcome={panel.outcome}
          onAdd={(name) => onAdd({ code: panel.code, name })}
          onRescan={closePanel}
          onRetry={() => void show(panel.code)}
          onTypeCode={startTyping}
          insets={insets}
          target={target}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, gap: 16 },
  typing: { flex: 1 },
  title: { fontSize: 22, fontWeight: '600' },
  block: { gap: 16, alignItems: 'flex-start' },
  body: { fontSize: 17, lineHeight: 24 },
  error: { color: '#B3261E', fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  camera: { flex: 1, backgroundColor: '#000000' },
  frameArea: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  frame: {
    width: '80%',
    aspectRatio: 1.6,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    borderRadius: 16,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  round: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundOn: { backgroundColor: 'rgba(255,255,255,0.85)' },
  icon: { fontSize: 22, color: '#FFFFFF' },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
});
