import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { deviceRecordedTime } from '@/platform/device-time';
import { MealFormScreen } from '@/screens/meal-form';
import { createLoadDish } from '@/services/load-dish';
import { useBarcodeLookup } from '@/services/use-barcode-lookup';
import { useRepositories } from '@/storage/repositories';
import type { Meal } from '@/storage/repositories/meal-repository';

const SUGGESTION_LIMIT = 5;

/** Edits or deletes a saved meal (FR-024 to FR-026). */
export default function EditMealRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { meals, suggestions, recipes, offProducts, ingredients } = useRepositories();
  const loadDish = useMemo(() => createLoadDish({ recipes, offProducts }), [recipes, offProducts]);
  const { scanBarcode, ensureBreakdown } = useBarcodeLookup();
  const [meal, setMeal] = useState<Meal | null | undefined>(undefined);
  const [initialTime] = useState(() => deviceRecordedTime());

  useEffect(() => {
    let current = true;
    meals.get(id).then(
      (found) => current && setMeal(found),
      () => current && setMeal(null),
    );
    return () => {
      current = false;
    };
  }, [id, meals]);

  useEffect(() => {
    if (meal === null) router.back();
  }, [meal]);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      {meal ? (
        <MealFormScreen
          initial={meal}
          initialTime={initialTime}
          now={() => Date.now()}
          toRecordedTime={deviceRecordedTime}
          searchSuggestions={(text) => suggestions.searchForMeal(text, SUGGESTION_LIMIT)}
          loadDish={loadDish}
          showRecipe={(id) =>
            router.push({ pathname: '/recipes/[id]', params: { id, fromMeal: '1' } })
          }
          hideSuggestion={(name) => suggestions.hide(name)}
          scanBarcode={scanBarcode}
          searchIngredients={(text) => ingredients.search(text, SUGGESTION_LIMIT)}
          ensureBreakdown={(code) => ensureBreakdown(code)}
          showProduct={(code) =>
            router.push({ pathname: '/product/[barcode]', params: { barcode: code } })
          }
          save={async (input) => {
            await meals.update(meal.id, input);
          }}
          onSaved={() => router.back()}
          onCancel={() => router.back()}
          deleteRecord={() => meals.delete(meal.id)}
          onDeleted={() => router.back()}
        />
      ) : (
        <ActivityIndicator style={{ flex: 1 }} />
      )}
    </SafeAreaView>
  );
}
