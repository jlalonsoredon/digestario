import { openTestDatabase, sequentialIds } from '../../test/test-database';
import { createMaintenance } from './maintenance';
import { createSymptomRepository } from './repositories/symptom-repository';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-10T20:00:00Z');

describe('createMaintenance', () => {
  it('closes symptoms ongoing for 10 hours or more', async () => {
    const db = await openTestDatabase();
    const deps = { newId: sequentialIds('s'), now: () => NOW };
    const symptoms = createSymptomRepository(db, deps);
    const start = NOW - 12 * HOUR;
    const created = await symptoms.create({
      type: 'gas',
      otherDescription: '',
      startedAt: { utc: start, tz: 'Europe/Madrid', offsetMin: 60 },
      intensity: 4,
      end: { kind: 'ongoing' },
      notes: '',
    });

    await createMaintenance(deps)(db);

    const after = await symptoms.get(created.id);
    expect(after?.endedAtUtc).toBe(start + 10 * HOUR);
    expect(after?.autoClosed).toBe(true);
  });
});
