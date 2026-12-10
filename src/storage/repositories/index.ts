import { randomUUID } from 'expo-crypto';
import { useMemo } from 'react';

import { useDatabase } from '../database-context';
import type { SqlDriver } from '../sql-driver';
import { createMealRepository, type MealRepository, type RepositoryDeps } from './meal-repository';
import { createSuggestionRepository, type SuggestionRepository } from './suggestion-repository';
import { createSymptomRepository, type SymptomRepository } from './symptom-repository';

export interface Repositories {
  meals: MealRepository;
  suggestions: SuggestionRepository;
  symptoms: SymptomRepository;
}

export function createRepositories(db: SqlDriver, deps: RepositoryDeps): Repositories {
  return {
    meals: createMealRepository(db, deps),
    suggestions: createSuggestionRepository(db),
    symptoms: createSymptomRepository(db, deps),
  };
}

export const appDeps: RepositoryDeps = { newId: () => randomUUID(), now: () => Date.now() };

/** Repositories over the opened encrypted database. */
export function useRepositories(): Repositories {
  const db = useDatabase();
  return useMemo(() => createRepositories(db, appDeps), [db]);
}
