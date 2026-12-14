import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeFormScreen } from '@/screens/recipes/form';
import { useBarcodeLookup } from '@/services/use-barcode-lookup';
import { useRepositories } from '@/storage/repositories';

const SUGGESTION_LIMIT = 5;

/** A new recipe (spec 3, US1.2). */
export default function NewRecipeRoute() {
  const { recipes, ingredients } = useRepositories();
  const { scanBarcode, ensureBreakdown } = useBarcodeLookup();
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <RecipeFormScreen
        searchIngredients={(text) => ingredients.search(text, SUGGESTION_LIMIT)}
        scanBarcode={() => scanBarcode('recipe')}
        ensureBreakdown={ensureBreakdown}
        save={async (input) => {
          await recipes.create(input);
        }}
        onSaved={() => router.back()}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}
