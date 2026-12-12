import type { LookupPreference } from '@/storage/repositories/app-state-repository';

import { createLookupGate, type NoticeAnswer } from './lookup-gate';

function setup(initial: LookupPreference | null, answer: NoticeAnswer = 'accept') {
  let stored = initial;
  const preferences = {
    lookupPreference: jest.fn(async () => stored),
    setLookupPreference: jest.fn(async (value: LookupPreference) => {
      stored = value;
    }),
  };
  const ask = jest.fn(async () => answer);
  return { gate: createLookupGate({ preferences, ask }), preferences, ask, stored: () => stored };
}

describe('lookup gate (FR-017, FR-018)', () => {
  it('asks once when unanswered and allows lookups if accepted', async () => {
    const { gate, ask, stored } = setup(null, 'accept');
    expect(await gate.allowNetwork()).toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(stored()).toBe('enabled');
    expect(await gate.allowNetwork()).toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('disables lookups for good if rejected, without asking again', async () => {
    const { gate, ask, stored } = setup(null, 'reject');
    expect(await gate.allowNetwork()).toBe(false);
    expect(stored()).toBe('disabled');
    expect(await gate.allowNetwork()).toBe(false);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('leaving the notice without answering allows nothing now and asks again later', async () => {
    const { gate, ask, preferences } = setup(null, 'dismiss');
    expect(await gate.allowNetwork()).toBe(false);
    expect(preferences.setLookupPreference).not.toHaveBeenCalled();
    await gate.allowNetwork();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('follows the setting without asking', async () => {
    expect(await setup('enabled').gate.allowNetwork()).toBe(true);
    const disabled = setup('disabled');
    expect(await disabled.gate.allowNetwork()).toBe(false);
    expect(disabled.ask).not.toHaveBeenCalled();
  });

  it('allows nothing if the answer cannot be saved', async () => {
    const { gate, preferences } = setup(null, 'accept');
    preferences.setLookupPreference.mockRejectedValueOnce(new Error('io'));
    expect(await gate.allowNetwork()).toBe(false);
  });
});
