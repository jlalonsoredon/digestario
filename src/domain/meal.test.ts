import { DomainError, type DomainErrorCode } from './errors';
import {
  FOOD_NAME_MAX,
  MEAL_NOTES_MAX,
  type MealInput,
  proposeMealType,
  validateMeal,
} from './meal';

const NOW = Date.parse('2026-12-10T12:00:00Z');
const MADRID = { tz: 'Europe/Madrid', offsetMin: 60 };

function input(overrides: Partial<MealInput> = {}): MealInput {
  return {
    eatenAt: { utc: Date.parse('2026-12-10T07:15:00Z'), ...MADRID },
    mealType: 'breakfast',
    items: [
      { name: 'Café con leche', portion: 'normal' },
      { name: 'Tostada con aceite', portion: 'large' },
    ],
    notes: '',
    ...overrides,
  };
}

function codeOf(run: () => unknown): DomainErrorCode | null {
  try {
    run();
    return null;
  } catch (error) {
    if (error instanceof DomainError) return error.code;
    throw error;
  }
}

describe('proposeMealType (FR-005)', () => {
  it.each([
    [0, 'snack'],
    [4, 'snack'],
    [5, 'breakfast'],
    [10, 'breakfast'],
    [11, 'mid_morning'],
    [12, 'mid_morning'],
    [13, 'lunch'],
    [15, 'lunch'],
    [16, 'afternoon_snack'],
    [19, 'afternoon_snack'],
    [20, 'dinner'],
    [23, 'dinner'],
  ] as const)('proposes %s h as %s', (hour, expected) => {
    expect(proposeMealType(hour)).toBe(expected);
  });
});

describe('validateMeal', () => {
  it('accepts a meal with foods and portions and derives its local day', () => {
    const meal = validateMeal(input(), NOW);
    expect(meal.localDate).toBe('2026-12-10');
    expect(meal.mealType).toBe('breakfast');
    expect(meal.items).toEqual([
      { name: 'Café con leche', nameNormalized: 'cafe con leche', portion: 'normal' },
      { name: 'Tostada con aceite', nameNormalized: 'tostada con aceite', portion: 'large' },
    ]);
    expect(meal.notes).toBeNull();
  });

  it('uses the local day of the meal time, not the UTC day', () => {
    const meal = validateMeal(
      input({ eatenAt: { utc: Date.parse('2026-12-09T23:10:00Z'), ...MADRID } }),
      NOW,
    );
    expect(meal.localDate).toBe('2026-12-10');
  });

  it('allows an empty meal type and foods without portion', () => {
    const meal = validateMeal(
      input({ mealType: null, items: [{ name: 'Agua', portion: null }] }),
      NOW,
    );
    expect(meal.mealType).toBeNull();
    expect(meal.items[0]?.portion).toBeNull();
  });

  it('cleans names and notes', () => {
    const meal = validateMeal(
      input({ items: [{ name: '  Yogur   natural ', portion: null }], notes: '  sin azúcar  ' }),
      NOW,
    );
    expect(meal.items[0]?.name).toBe('Yogur natural');
    expect(meal.notes).toBe('sin azúcar');
  });

  it('ignores rows left completely empty', () => {
    const meal = validateMeal(
      input({
        items: [
          { name: 'Manzana', portion: 'small' },
          { name: '   ', portion: null },
        ],
      }),
      NOW,
    );
    expect(meal.items.map((item) => item.name)).toEqual(['Manzana']);
  });

  it('requires at least one food (FR-003)', () => {
    expect(codeOf(() => validateMeal(input({ items: [] }), NOW))).toBe('meal.noItems');
    expect(codeOf(() => validateMeal(input({ items: [{ name: ' ', portion: null }] }), NOW))).toBe(
      'meal.noItems',
    );
  });

  it('rejects a portion without a food name', () => {
    expect(
      codeOf(() =>
        validateMeal(
          input({
            items: [
              { name: 'Pan', portion: null },
              { name: '', portion: 'large' },
            ],
          }),
          NOW,
        ),
      ),
    ).toBe('meal.itemNameEmpty');
  });

  it('limits food names to 100 characters (FR-006)', () => {
    const ok = 'a'.repeat(FOOD_NAME_MAX);
    expect(FOOD_NAME_MAX).toBe(100);
    expect(() => validateMeal(input({ items: [{ name: ok, portion: null }] }), NOW)).not.toThrow();
    expect(
      codeOf(() => validateMeal(input({ items: [{ name: `${ok}b`, portion: null }] }), NOW)),
    ).toBe('meal.itemNameTooLong');
  });

  it('limits notes to 1000 characters (FR-003)', () => {
    expect(MEAL_NOTES_MAX).toBe(1000);
    expect(() => validateMeal(input({ notes: 'n'.repeat(1000) }), NOW)).not.toThrow();
    expect(codeOf(() => validateMeal(input({ notes: 'n'.repeat(1001) }), NOW))).toBe(
      'meal.notesTooLong',
    );
  });

  it('rejects a time in the future (FR-007)', () => {
    expect(
      codeOf(() => validateMeal(input({ eatenAt: { utc: NOW + 60_000, ...MADRID } }), NOW)),
    ).toBe('time.inFuture');
  });
});

describe('validateMeal · recipe dishes (spec 3, data-model.md meal_item.recipe_id)', () => {
  // Fictitious dish (CLAUDE.md rule 7).
  const dish = {
    recipeId: 'recipe-1',
    finalWeightG: null,
    modified: false,
    ingredients: [
      { ingredientId: 'ing-1', name: 'Lentejas', barcode: null, amount: null, off: null },
    ],
  };

  it('accepts a food that is a dish and keeps its copy', () => {
    const valid = validateMeal(
      input({ items: [{ name: ' Lentejas de prueba ', portion: 'normal', dish }] }),
      NOW,
    );
    expect(valid.items).toEqual([
      {
        name: 'Lentejas de prueba',
        nameNormalized: 'lentejas de prueba',
        portion: 'normal',
        dish,
      },
    ]);
  });

  it('requires at least one ingredient in a dish', () => {
    expect(
      codeOf(() =>
        validateMeal(
          input({
            items: [
              { name: 'Lentejas de prueba', portion: null, dish: { ...dish, ingredients: [] } },
            ],
          }),
          NOW,
        ),
      ),
    ).toBe('meal.dishWithoutIngredients');
  });

  it('checks the name of a dish like any food', () => {
    expect(
      codeOf(() => validateMeal(input({ items: [{ name: ' ', portion: null, dish }] }), NOW)),
    ).toBe('meal.itemNameEmpty');
  });

  it('leaves foods without a dish as in spec 1', () => {
    const valid = validateMeal(input(), NOW);
    expect(valid.items.every((item) => !('dish' in item))).toBe(true);
  });
});
