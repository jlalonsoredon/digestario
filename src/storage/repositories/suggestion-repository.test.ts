import { lentilsRecipe } from '../../../test/recipe-builders';
import { openTestDatabase, sequentialIds } from '../../../test/test-database';
import { createIngredientRepository } from './ingredient-repository';
import { createMealRepository } from './meal-repository';
import { createRecipeRepository } from './recipe-repository';
import { createSuggestionRepository } from './suggestion-repository';

const NOW = Date.parse('2026-12-10T20:00:00Z');
const MADRID = { tz: 'Europe/Madrid', offsetMin: 60 };

async function setup(history: [iso: string, name: string][]) {
  const db = await openTestDatabase();
  const meals = createMealRepository(db, { newId: sequentialIds(), now: () => NOW });
  for (const [iso, name] of history) {
    await meals.create({
      eatenAt: { utc: Date.parse(iso), ...MADRID },
      mealType: null,
      items: [{ name, portion: null }],
      notes: '',
    });
  }
  return { db, suggestions: createSuggestionRepository(db) };
}

describe('SuggestionRepository.search (FR-008, FR-009)', () => {
  it('suggests foods used before that contain the typed text', async () => {
    const { suggestions } = await setup([
      ['2026-12-01T08:00:00Z', 'Yogur natural'],
      ['2026-12-02T13:00:00Z', 'Lentejas'],
    ]);
    expect(await suggestions.search('yog', 10)).toEqual(['Yogur natural']);
    expect(await suggestions.search('natu', 10)).toEqual(['Yogur natural']);
  });

  it('ignores case, accents and extra spaces', async () => {
    const { suggestions } = await setup([['2026-12-01T08:00:00Z', 'Café con leche']]);
    expect(await suggestions.search('  CAFE ', 10)).toEqual(['Café con leche']);
    expect(await suggestions.search('café   con', 10)).toEqual(['Café con leche']);
  });

  it('shows each food once, with its most recent spelling', async () => {
    const { suggestions } = await setup([
      ['2026-12-01T08:00:00Z', 'yogur natural '],
      ['2026-12-03T08:00:00Z', 'Yogur Natural'],
      ['2026-12-02T08:00:00Z', 'yogur  natural'],
    ]);
    expect(await suggestions.search('yogur', 10)).toEqual(['Yogur Natural']);
  });

  it('lists the most recently used first and respects the limit', async () => {
    const { suggestions } = await setup([
      ['2026-12-01T08:00:00Z', 'Pan integral'],
      ['2026-12-05T08:00:00Z', 'Pan de molde'],
      ['2026-12-03T08:00:00Z', 'Panecillo'],
    ]);
    expect(await suggestions.search('pan', 10)).toEqual([
      'Pan de molde',
      'Panecillo',
      'Pan integral',
    ]);
    expect(await suggestions.search('pan', 2)).toEqual(['Pan de molde', 'Panecillo']);
  });

  it('leaves out hidden suggestions', async () => {
    const { db, suggestions } = await setup([
      ['2026-12-01T08:00:00Z', 'Yogurt'],
      ['2026-12-02T08:00:00Z', 'Yogur natural'],
    ]);
    await db.run(
      'INSERT INTO hidden_food_suggestion (name_normalized, hidden_at_utc) VALUES (?, ?)',
      ['yogurt', NOW],
    );
    expect(await suggestions.search('yog', 10)).toEqual(['Yogur natural']);
  });

  it('returns nothing for empty text or SQL wildcards', async () => {
    const { suggestions } = await setup([['2026-12-01T08:00:00Z', 'Arroz']]);
    expect(await suggestions.search('   ', 10)).toEqual([]);
    expect(await suggestions.search('%', 10)).toEqual([]);
    expect(await suggestions.search('_', 10)).toEqual([]);
  });
});

describe('SuggestionRepository.hide (FR-010)', () => {
  it('stops suggesting a food without changing the records that use it', async () => {
    const { db, suggestions } = await setup([
      ['2026-12-01T08:00:00Z', 'Yogurr'],
      ['2026-12-02T08:00:00Z', 'Yogur natural'],
    ]);
    await suggestions.hide('  YOGURR ');

    expect(await suggestions.search('yog', 10)).toEqual(['Yogur natural']);
    const names = await db.all<{ name: string }>('SELECT name FROM meal_item ORDER BY name');
    expect(names.map((row) => row.name)).toEqual(['Yogur natural', 'Yogurr']);
  });

  it('hiding twice is harmless', async () => {
    const { db, suggestions } = await setup([['2026-12-01T08:00:00Z', 'Yogurr']]);
    await suggestions.hide('Yogurr');
    await suggestions.hide('yogurr');
    const row = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM hidden_food_suggestion');
    expect(row?.n).toBe(1);
  });
});

describe('SuggestionRepository.searchForMeal (spec 3, FR-015, research R7)', () => {
  async function withRecipes(history: [iso: string, name: string][], recipeNames: string[]) {
    const { db, suggestions } = await setup(history);
    const deps = { newId: sequentialIds('r'), now: () => NOW };
    const recipes = createRecipeRepository(db, {
      ...deps,
      ingredients: createIngredientRepository(db, deps),
    });
    const created = [];
    for (const name of recipeNames) created.push(await recipes.create(lentilsRecipe({ name })));
    return { db, suggestions, created };
  }

  it('offers active recipes first, then foods from the history, within one limit', async () => {
    const { suggestions, created } = await withRecipes(
      [
        ['2026-12-01T08:00:00Z', 'Lentejas sueltas'],
        ['2026-12-02T08:00:00Z', 'Lenteja roja'],
      ],
      ['Lentejas de prueba', 'Crema de lentejas'],
    );
    const [lentils, cream] = created;
    expect(await suggestions.searchForMeal('lentej', 10)).toEqual([
      { kind: 'recipe', id: cream!.id, name: 'Crema de lentejas' },
      { kind: 'recipe', id: lentils!.id, name: 'Lentejas de prueba' },
      { kind: 'food', name: 'Lenteja roja' },
      { kind: 'food', name: 'Lentejas sueltas' },
    ]);
    expect(await suggestions.searchForMeal('lentej', 3)).toHaveLength(3);
  });

  it('leaves out deactivated recipes', async () => {
    const { db, suggestions, created } = await withRecipes([], ['Lentejas de prueba']);
    await db.run('UPDATE recipe SET archived_at_utc = ? WHERE id = ?', [NOW, created[0]!.id]);
    expect(await suggestions.searchForMeal('lentej', 10)).toEqual([]);
  });

  it('does not offer a history food that has the name of an active recipe twice', async () => {
    const { suggestions, created } = await withRecipes(
      [['2026-12-01T08:00:00Z', 'Lentejas de prueba']],
      ['Lentejas de prueba'],
    );
    expect(await suggestions.searchForMeal('lentej', 10)).toEqual([
      { kind: 'recipe', id: created[0]!.id, name: 'Lentejas de prueba' },
    ]);
  });

  it('returns nothing for empty text', async () => {
    const { suggestions } = await withRecipes([], ['Lentejas de prueba']);
    expect(await suggestions.searchForMeal('  ', 10)).toEqual([]);
  });
});
