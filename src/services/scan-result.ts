/**
 * Hands an answer from a screen back to the form that opened it (T027): the form asks with
 * `request()`, opens the screen with the id, and the screen calls `deliver` or `cancel`.
 * Only one request waits at a time.
 */
export interface AnswerChannel<T> {
  request(): { id: string; result: Promise<T | null> };
  /** Returns false when the id is unknown or already answered. */
  deliver(id: string, value: T): boolean;
  cancel(id: string): void;
}

export function createAnswerChannel<T>(): AnswerChannel<T> {
  let next = 0;
  const waiting = new Map<string, (value: T | null) => void>();

  function settle(id: string, value: T | null): boolean {
    const resolve = waiting.get(id);
    if (resolve === undefined) return false;
    waiting.delete(id);
    resolve(value);
    return true;
  }

  return {
    request() {
      for (const id of [...waiting.keys()]) settle(id, null);
      next += 1;
      const id = String(next);
      const result = new Promise<T | null>((resolve) => waiting.set(id, resolve));
      return { id, result };
    },
    deliver: (id, value) => settle(id, value),
    cancel(id) {
      settle(id, null);
    },
  };
}

/**
 * What the scanner hands back to the food it was opened from (spec 2, FR-039): the normalized
 * code with the panel's name ("Añadir a la toma") or with `null` ("Añadir sin nombre").
 */
export interface ScanAnswer {
  code: string;
  name: string | null;
}

export const scanChannel = createAnswerChannel<ScanAnswer>();

/** Where a scanned product goes (spec 3, FR-022, research R8): the panel's main button. */
export type ScanTarget = 'meal' | 'recipe' | 'dish';
