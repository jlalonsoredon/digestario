import type { SqlDriver } from './sql-driver';
import { createSymptomRepository } from './repositories/symptom-repository';
import type { RepositoryDeps } from './repositories/meal-repository';

/** Housekeeping run on open and on each return to the foreground (FR-016). */
export function createMaintenance(deps: RepositoryDeps) {
  return async (db: SqlDriver): Promise<void> => {
    await createSymptomRepository(db, deps).autoCloseOverdue(deps.now());
  };
}
