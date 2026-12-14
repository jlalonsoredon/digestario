import { randomUUID } from 'expo-crypto';
import { useMemo } from 'react';

import { useDatabase } from '../database-context';
import type { SqlDriver } from '../sql-driver';
import { type AppStateRepository, createAppStateRepository } from './app-state-repository';
import { type BarcodeNameRepository, createBarcodeNameRepository } from './barcode-name-repository';
import { createDayRepository, type DayRepository } from './day-repository';
import { createIngredientRepository, type IngredientRepository } from './ingredient-repository';
import { createMealRepository, type MealRepository, type RepositoryDeps } from './meal-repository';
import { createOffProductRepository, type OffProductRepository } from './off-product-repository';
import { createRecipeRepository, type RecipeRepository } from './recipe-repository';
import { createSuggestionRepository, type SuggestionRepository } from './suggestion-repository';
import { createSymptomRepository, type SymptomRepository } from './symptom-repository';

export interface Repositories {
  appState: AppStateRepository;
  barcodeNames: BarcodeNameRepository;
  days: DayRepository;
  ingredients: IngredientRepository;
  meals: MealRepository;
  offProducts: OffProductRepository;
  recipes: RecipeRepository;
  suggestions: SuggestionRepository;
  symptoms: SymptomRepository;
}

export function createRepositories(db: SqlDriver, deps: RepositoryDeps): Repositories {
  const ingredients = createIngredientRepository(db, deps);
  return {
    appState: createAppStateRepository(db, deps),
    barcodeNames: createBarcodeNameRepository(db),
    days: createDayRepository(db, deps),
    ingredients,
    meals: createMealRepository(db, deps),
    offProducts: createOffProductRepository(db, deps),
    recipes: createRecipeRepository(db, { ...deps, ingredients }),
    suggestions: createSuggestionRepository(db, deps),
    symptoms: createSymptomRepository(db, deps),
  };
}

export const appDeps: RepositoryDeps = { newId: () => randomUUID(), now: () => Date.now() };

/** Repositories over the opened encrypted database. */
export function useRepositories(): Repositories {
  const db = useDatabase();
  return useMemo(() => createRepositories(db, appDeps), [db]);
}
