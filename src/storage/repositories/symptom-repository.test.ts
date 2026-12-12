import type { SymptomInput } from '@/domain/symptom';

import { openTestDatabase, sequentialIds } from '../../../test/test-database';
import { createSymptomRepository } from './symptom-repository';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-10T20:00:00Z');
const MADRID = { tz: 'Europe/Madrid', offsetMin: 60 };

// Fictitious records (CLAUDE.md rule 7).
function symptom(iso: string, overrides: Partial<SymptomInput> = {}): SymptomInput {
  return {
    type: 'bloating',
    otherDescription: '',
    startedAt: { utc: Date.parse(iso), ...MADRID },
    intensity: 6,
    end: { kind: 'ongoing' },
    notes: '',
    ...overrides,
  };
}

async function setup(now = NOW) {
  const db = await openTestDatabase();
  const clock = { now };
  const repo = createSymptomRepository(db, { newId: sequentialIds('s'), now: () => clock.now });
  return { db, repo, clock };
}

describe('SymptomRepository', () => {
  it('creates a symptom and lists it on the day it started', async () => {
    const { repo } = await setup();
    const start = Date.parse('2026-12-10T13:00:00Z');
    const created = await repo.create(
      symptom('2026-12-10T13:00:00Z', {
        end: { kind: 'duration', minutes: 150 },
        notes: 'Tras comer',
      }),
    );

    expect(created).toEqual({
      id: 's-1',
      type: 'bloating',
      otherDescription: null,
      startedAt: { utc: start, ...MADRID },
      localDate: '2026-12-10',
      intensity: 6,
      endedAtUtc: start + 2.5 * HOUR,
      autoClosed: false,
      notes: 'Tras comer',
    });
    expect(await repo.listByLocalDate('2026-12-10')).toEqual([created]);
    expect(await repo.get('s-1')).toEqual(created);
    expect(await repo.get('missing')).toBeNull();
  });

  it('lists by the local day of the start, ordered by time (FR-018)', async () => {
    const { repo } = await setup();
    await repo.create(symptom('2026-12-09T22:00:00Z', { end: { kind: 'duration', minutes: 180 } }));
    await repo.create(symptom('2026-12-10T15:00:00Z', { type: 'gas' }));
    await repo.create(symptom('2026-12-10T09:00:00Z', { type: 'nausea' }));

    expect((await repo.listByLocalDate('2026-12-09')).map((s) => s.type)).toEqual(['bloating']);
    expect((await repo.listByLocalDate('2026-12-10')).map((s) => s.type)).toEqual([
      'nausea',
      'gas',
    ]);
  });

  it('validates before saving', async () => {
    const { repo, db } = await setup();
    await expect(
      repo.create(symptom('2026-12-10T13:00:00Z', { type: 'other' })),
    ).rejects.toMatchObject({ code: 'symptom.otherDescriptionRequired' });
    const row = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM symptom');
    expect(row?.n).toBe(0);
  });

  it('closes a symptom that is still ongoing by updating it', async () => {
    const { repo } = await setup();
    const created = await repo.create(symptom('2026-12-10T13:00:00Z'));
    const end = Date.parse('2026-12-10T15:30:00Z');

    const updated = await repo.update(created.id, {
      ...symptom('2026-12-10T13:00:00Z'),
      end: { kind: 'at', utc: end },
    });
    expect(updated.endedAtUtc).toBe(end);
    expect(await repo.get(created.id)).toEqual(updated);
  });

  it('auto-closes symptoms ongoing for 10 hours or more (FR-016)', async () => {
    const { repo, clock } = await setup(Date.parse('2026-12-10T20:00:00Z'));
    const old = await repo.create(symptom('2026-12-10T08:00:00Z')); // 12 h ago
    const recent = await repo.create(symptom('2026-12-10T12:00:00Z')); // 8 h ago
    const closed = await repo.create(
      symptom('2026-12-10T07:00:00Z', { end: { kind: 'duration', minutes: 60 } }),
    );

    expect(await repo.autoCloseOverdue(clock.now)).toBe(1);

    const afterOld = await repo.get(old.id);
    expect(afterOld?.endedAtUtc).toBe(old.startedAt.utc + 10 * HOUR);
    expect(afterOld?.autoClosed).toBe(true);
    expect((await repo.get(recent.id))?.endedAtUtc).toBeNull();
    expect(await repo.get(closed.id)).toEqual(closed);

    expect(await repo.autoCloseOverdue(clock.now)).toBe(0);
  });

  it('clears the automatic mark when the end is corrected, and only then (FR-017)', async () => {
    const { repo } = await setup();
    const created = await repo.create(symptom('2026-12-10T08:00:00Z'));
    await repo.autoCloseOverdue(NOW);
    const auto = await repo.get(created.id);
    if (auto === null || auto.endedAtUtc === null)
      throw new Error('expected an auto-closed symptom');

    const notesOnly = await repo.update(created.id, {
      ...symptom('2026-12-10T08:00:00Z', { notes: 'Más suave al final' }),
      end: { kind: 'at', utc: auto.endedAtUtc },
    });
    expect(notesOnly.autoClosed).toBe(true);

    const corrected = await repo.update(created.id, {
      ...symptom('2026-12-10T08:00:00Z'),
      end: { kind: 'at', utc: Date.parse('2026-12-10T11:00:00Z') },
    });
    expect(corrected.autoClosed).toBe(false);
  });
});

describe('SymptomRepository.delete (FR-026)', () => {
  it('deletes a symptom for good', async () => {
    const { repo, db } = await setup();
    const created = await repo.create(symptom('2026-12-10T13:00:00Z'));
    await repo.delete(created.id);
    expect(await repo.get(created.id)).toBeNull();
    const row = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM symptom');
    expect(row?.n).toBe(0);
  });

  it('moves a symptom to its new day when its start changes', async () => {
    const { repo } = await setup();
    const created = await repo.create(symptom('2026-12-10T13:00:00Z'));
    await repo.update(created.id, symptom('2026-12-08T13:00:00Z'));
    expect(await repo.listByLocalDate('2026-12-10')).toEqual([]);
    expect((await repo.listByLocalDate('2026-12-08')).map((s) => s.id)).toEqual([created.id]);
  });
});
