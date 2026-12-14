import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ArchiveActions } from '@/components/archive-actions';
import { t } from '@/i18n';

export interface ArchivedRecipe {
  id: string;
  name: string;
  /** Meals that use it (FR-013). */
  meals: number;
}

interface Props {
  loadArchived: () => Promise<ArchivedRecipe[]>;
  reactivate: (id: string, newName?: string) => Promise<void>;
  deletePermanently: (id: string) => Promise<void>;
}

type State =
  { status: 'loading' } | { status: 'failed' } | { status: 'loaded'; recipes: ArchivedRecipe[] };

function inUse(meals: number): string | null {
  if (meals === 0) return null;
  return meals === 1 ? t('recipes.inUseOne') : t('recipes.inUseMany', { count: meals });
}

/** US5.2-US5.6: deactivated recipes, to reactivate or, if no meal uses them, delete for good. */
export function ArchivedRecipesScreen({ loadArchived, reactivate, deletePermanently }: Props) {
  const [state, setState] = useState<State>({ status: 'loading' });
  // Bumped after each change, to read the list again.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    loadArchived().then(
      (recipes) => current && setState({ status: 'loaded', recipes }),
      () => current && setState({ status: 'failed' }),
    );
    return () => {
      current = false;
    };
  }, [loadArchived, version]);

  const reload = () => setVersion((n) => n + 1);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('recipes.archivedTitle')}
      </Text>
      {state.status === 'failed' && (
        <Text accessibilityRole="alert" style={styles.error}>
          {t('recipes.loadError')}
        </Text>
      )}
      {state.status === 'loaded' && state.recipes.length === 0 && (
        <Text style={styles.empty}>{t('recipes.archivedEmpty')}</Text>
      )}
      {state.status === 'loaded' &&
        state.recipes.map((recipe) => (
          <View key={recipe.id} style={styles.item}>
            <Text style={styles.name}>{recipe.name}</Text>
            <ArchiveActions
              name={recipe.name}
              archived
              archiveMessage={t('recipes.deactivateQuestion', { name: recipe.name })}
              onReactivate={async (newName) => {
                await reactivate(recipe.id, newName);
                reload();
              }}
              onDelete={async () => {
                await deletePermanently(recipe.id);
                reload();
              }}
              deleteBlocked={inUse(recipe.meals)}
            />
          </View>
        ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  title: { fontSize: 24, fontWeight: '600' },
  item: { gap: 4, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 18 },
  empty: { fontSize: 16, color: '#555555' },
  error: { color: '#B3261E', fontSize: 16 },
});
