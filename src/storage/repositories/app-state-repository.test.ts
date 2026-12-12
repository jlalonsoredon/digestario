import { openTestDatabase } from '../../../test/test-database';
import { createAppStateRepository } from './app-state-repository';

const NOW = Date.parse('2026-12-11T09:00:00Z');

describe('AppStateRepository (FR-002)', () => {
  it('has no notice acceptance at first', async () => {
    const repo = createAppStateRepository(await openTestDatabase(), { now: () => NOW });
    expect(await repo.noticeAcceptedAt()).toBeNull();
  });

  it('stores when the notice was accepted', async () => {
    const db = await openTestDatabase();
    const repo = createAppStateRepository(db, { now: () => NOW });
    await repo.acceptNotice();

    expect(await repo.noticeAcceptedAt()).toBe(NOW);
    const row = await db.get<{ value: string }>(
      "SELECT value FROM app_state WHERE key = 'notice_accepted_at_utc'",
    );
    expect(row?.value).toBe(String(NOW));
  });

  it('keeps a single row when accepted again', async () => {
    const db = await openTestDatabase();
    const clock = { now: NOW };
    const repo = createAppStateRepository(db, { now: () => clock.now });
    await repo.acceptNotice();
    clock.now = NOW + 1000;
    await repo.acceptNotice();

    expect(await repo.noticeAcceptedAt()).toBe(NOW + 1000);
    const row = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM app_state');
    expect(row?.n).toBe(1);
  });
});

describe('lookup preference (FR-017, FR-018)', () => {
  it('is unanswered at first, then keeps what the user chose', async () => {
    const db = await openTestDatabase();
    const repo = createAppStateRepository(db, { now: () => 0 });
    expect(await repo.lookupPreference()).toBeNull();
    await repo.setLookupPreference('disabled');
    expect(await repo.lookupPreference()).toBe('disabled');
    await repo.setLookupPreference('enabled');
    expect(await repo.lookupPreference()).toBe('enabled');
  });
});
