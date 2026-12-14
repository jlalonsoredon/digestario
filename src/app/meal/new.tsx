import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { deviceRecordedTime } from '@/platform/device-time';
import { MealFormScreen } from '@/screens/meal-form';
import { createLoadDish } from '@/services/load-dish';
import { useBarcodeLookup } from '@/services/use-barcode-lookup';
import { useRepositories } from '@/storage/repositories';

const SUGGESTION_LIMIT = 5;

export default function NewMealRoute() {
  const { meals, suggestions, recipes, offProducts, ingredients } = useRepositories();
  const loadDish = useMemo(() => createLoadDish({ recipes, offProducts }), [recipes, offProducts]);
  const { scanBarcode, ensureBreakdown } = useBarcodeLookup();
  const [initialTime] = useState(() => deviceRecordedTime());

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <MealFormScreen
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
          await meals.create(input);
        }}
        onSaved={() => router.back()}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}
