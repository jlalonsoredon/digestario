import { useCallback } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArchivedRecipesScreen } from '@/screens/recipes/archived';
import { useRepositories } from '@/storage/repositories';

/** Deactivated recipes (spec 3, US5.2-US5.6). */
export default function ArchivedRecipesRoute() {
  const { recipes } = useRepositories();
  const loadArchived = useCallback(async () => {
    const archived = await recipes.listArchived();
    return Promise.all(
      archived.map(async (recipe) => ({
        ...recipe,
        meals: (await recipes.usage(recipe.id)).meals,
      })),
    );
  }, [recipes]);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ArchivedRecipesScreen
        loadArchived={loadArchived}
        reactivate={(id, newName) => recipes.reactivate(id, newName)}
        deletePermanently={(id) => recipes.deletePermanently(id)}
      />
    </SafeAreaView>
  );
}
