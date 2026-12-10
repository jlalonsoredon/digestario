// In-memory stand-in for the device secure store, for tests only.
import type { KeyStore } from '../src/storage/key-store';

export function createMemoryKeyStore(initial: Record<string, string> = {}): KeyStore & {
  entries: Map<string, string>;
} {
  const entries = new Map(Object.entries(initial));
  return {
    entries,
    async get(name) {
      return entries.get(name) ?? null;
    },
    async set(name, value) {
      entries.set(name, value);
    },
    async delete(name) {
      entries.delete(name);
    },
  };
}
