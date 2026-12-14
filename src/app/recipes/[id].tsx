import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeFormScreen } from '@/screens/recipes/form';
import { useBarcodeLookup } from '@/services/use-barcode-lookup';
import { useRepositories } from '@/storage/repositories';
import type { Recipe } from '@/storage/repositories/recipe-repository';

const SUGGESTION_LIMIT = 5;

/** Edits a saved recipe; meals keep their own copy (spec 3, FR-005). */
export default function EditRecipeRoute() {
  const { id, fromMeal } = useLocalSearchParams<{ id: string; fromMeal?: string }>();
  const { recipes, ingredients } = useRepositories();
  const { scanBarcode, ensureBreakdown } = useBarcodeLookup();
  const [recipe, setRecipe] = useState<Recipe | null | undefined>(undefined);

  useEffect(() => {
    let current = true;
    recipes.get(id).then(
      (found) => current && setRecipe(found),
      () => current && setRecipe(null),
    );
    return () => {
      current = false;
    };
  }, [id, recipes]);

  useEffect(() => {
    if (recipe === null) router.back();
  }, [recipe]);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      {recipe ? (
        <RecipeFormScreen
          initial={recipe}
          fromMeal={fromMeal === '1'}
          searchIngredients={(text) => ingredients.search(text, SUGGESTION_LIMIT)}
          scanBarcode={() => scanBarcode('recipe')}
          ensureBreakdown={ensureBreakdown}
          save={async (input) => {
            await recipes.update(recipe.id, input);
          }}
          onSaved={() => router.back()}
          onCancel={() => router.back()}
          archive={() => recipes.archive(recipe.id)}
          onArchived={() => router.back()}
        />
      ) : (
        <ActivityIndicator style={{ flex: 1 }} />
      )}
    </SafeAreaView>
  );
}
