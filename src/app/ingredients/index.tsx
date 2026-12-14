import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IngredientListScreen } from '@/screens/ingredients/list';
import { useRepositories } from '@/storage/repositories';

/** The ingredient catalog (spec 3, US6.1-US6.4). */
export default function IngredientsRoute() {
  const { ingredients } = useRepositories();
  // A new loader each time the screen regains focus, so it shows a reactivated ingredient.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));
  const loadActive = useCallback(() => {
    void visits;
    return ingredients.listActive();
  }, [ingredients, visits]);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <IngredientListScreen
        loadActive={loadActive}
        rename={(id, name) => ingredients.rename(id, name)}
        archive={(id) => ingredients.archive(id)}
        onShowArchived={() => router.push('/ingredients/archived')}
      />
    </SafeAreaView>
  );
}
