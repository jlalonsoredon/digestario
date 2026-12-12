import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import type { NativeSyntheticEvent, ViewProps } from 'react-native';

/** Formats the native reader looks for (spec 2, FR-002). */
export type ScannedFormat = 'EAN_13' | 'EAN_8' | 'UPC_A' | 'UPC_E';

export interface BarcodeEvent {
  text: string;
  format: ScannedFormat;
}

export interface ScannerErrorEvent {
  code: 'camera_unavailable';
}

export interface ScannerReadyEvent {
  /** Whether the phone has a flash for the torch (spec 2, FR-035). */
  hasFlash: boolean;
}

export interface BarcodeScannerViewProps extends ViewProps {
  /** While true, camera frames are analysed; false stops reading. */
  active: boolean;
  /** Flash on or off; ignored when the phone has none. */
  torch: boolean;
  onReady?: (event: NativeSyntheticEvent<ScannerReadyEvent>) => void;
  onBarcode?: (event: NativeSyntheticEvent<BarcodeEvent>) => void;
  onError?: (event: NativeSyntheticEvent<ScannerErrorEvent>) => void;
}

/**
 * Camera preview that reads retail barcodes on the device (CameraX + zxing-cpp).
 * It saves no images and opens no connections (contracts/scanner.md).
 */
export const BarcodeScannerView: ComponentType<BarcodeScannerViewProps> =
  requireNativeView('BarcodeScanner');
