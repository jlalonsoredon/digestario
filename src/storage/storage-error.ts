export type StorageErrorCode = 'storage.encryptionUnavailable' | 'storage.invalidKey';

/** Storage failures with a stable code. Never carries keys or user data. */
export class StorageError extends Error {
  readonly code: StorageErrorCode;

  constructor(code: StorageErrorCode) {
    super(code);
    this.name = 'StorageError';
    this.code = code;
  }
}
