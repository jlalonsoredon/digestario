/** Name of the database key entry in the device secure store. */
export const DATABASE_KEY_NAME = 'digestario.db_key';

/** Device secure store (expo-secure-store in the app). */
export interface KeyStore {
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<void>;
  delete(name: string): Promise<void>;
}

export const DATABASE_KEY_BYTES = 32;

const HEX_KEY = /^[0-9a-f]{64}$/;

export function isValidKeyHex(value: string): boolean {
  return HEX_KEY.test(value);
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Present while a full wipe is in progress (research R4). */
export const WIPE_PENDING_NAME = 'digestario.wipe_pending';
