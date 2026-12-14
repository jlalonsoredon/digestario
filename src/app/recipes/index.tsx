import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeListScreen } from '@/screens/recipes/list';
import { useRepositories } from '@/storage/repositories';

/** Active recipes (spec 3, US1.1), with the deactivated ones (US5.2) and the catalog (US6.1). */
export default function RecipesRoute() {
  const { recipes } = useRepositories();
  // A new loader each time the list regains focus, so it shows a recipe just saved.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));
  const loadRecipes = useCallback(() => {
    void visits;
    return recipes.listActive();
  }, [recipes, visits]);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <RecipeListScreen
        key={visits}
        loadRecipes={loadRecipes}
        onNew={() => router.push('/recipes/new')}
        onOpen={(id) => router.push({ pathname: '/recipes/[id]', params: { id } })}
        onShowArchived={() => router.push('/recipes/archived')}
        onShowIngredients={() => router.push('/ingredients')}
      />
    </SafeAreaView>
  );
}
