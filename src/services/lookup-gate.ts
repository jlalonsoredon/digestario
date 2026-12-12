import type {
  AppStateRepository,
  LookupPreference,
} from '@/storage/repositories/app-state-repository';

/** What the user did with the lookup notice; "dismiss" = left without answering. */
export type NoticeAnswer = 'accept' | 'reject' | 'dismiss';

export interface LookupGate {
  /** Whether an Open Food Facts lookup may happen now; asks first if never answered. */
  allowNetwork(): Promise<boolean>;
}

/** The only way to decide a lookup (spec 2, FR-017, FR-018). */
export function createLookupGate(deps: {
  preferences: Pick<AppStateRepository, 'lookupPreference' | 'setLookupPreference'>;
  ask: () => Promise<NoticeAnswer>;
}): LookupGate {
  return {
    async allowNetwork() {
      const current = await deps.preferences.lookupPreference();
      if (current !== null) return current === 'enabled';

      const answer = await deps.ask();
      if (answer === 'dismiss') return false;
      const value: LookupPreference = answer === 'accept' ? 'enabled' : 'disabled';
      try {
        await deps.preferences.setLookupPreference(value);
      } catch {
        return false;
      }
      return value === 'enabled';
    },
  };
}
