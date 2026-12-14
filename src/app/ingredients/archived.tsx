import { useCallback } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArchivedIngredientsScreen } from '@/screens/ingredients/archived';
import { useRepositories } from '@/storage/repositories';

/** Deactivated ingredients (spec 3, US6.5, US6.6). */
export default function ArchivedIngredientsRoute() {
  const { ingredients } = useRepositories();
  const loadArchived = useCallback(async () => {
    const archived = await ingredients.listArchived();
    return Promise.all(
      archived.map(async ({ id, name }) => ({ id, name, ...(await ingredients.usage(id)) })),
    );
  }, [ingredients]);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ArchivedIngredientsScreen
        loadArchived={loadArchived}
        reactivate={(id, newName) => ingredients.reactivate(id, newName)}
        deletePermanently={(id) => ingredients.deletePermanently(id)}
      />
    </SafeAreaView>
  );
}
