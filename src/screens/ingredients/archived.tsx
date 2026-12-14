import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ArchiveActions } from '@/components/archive-actions';
import { t } from '@/i18n';

export interface ArchivedIngredient {
  id: string;
  name: string;
  /** Names of the recipes that use it, active or not (FR-013). */
  recipes: string[];
  /** Saved meals that use it. */
  meals: number;
}

interface Props {
  loadArchived: () => Promise<ArchivedIngredient[]>;
  reactivate: (id: string, newName?: string) => Promise<void>;
  deletePermanently: (id: string) => Promise<void>;
}

/** FR-013: why it cannot be deleted for good, naming the recipes; null when it can. */
export function whereUsed(usage: { recipes: string[]; meals: number }): string | null {
  const parts: string[] = [];
  if (usage.recipes.length === 1) {
    parts.push(t('ingredients.usedByRecipeOne', { names: usage.recipes[0]! }));
  } else if (usage.recipes.length > 1) {
    parts.push(t('ingredients.usedByRecipesMany', { names: usage.recipes.join(', ') }));
  }
  if (usage.meals === 1) parts.push(t('ingredients.usedByMealOne'));
  else if (usage.meals > 1) parts.push(t('ingredients.usedByMealsMany', { count: usage.meals }));
  return parts.length === 0 ? null : t('ingredients.inUse', { where: parts.join('; ') });
}

type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'loaded'; ingredients: ArchivedIngredient[] };

/** US6.5, US6.6: deactivated ingredients, to reactivate or, if unused, delete for good. */
export function ArchivedIngredientsScreen({ loadArchived, reactivate, deletePermanently }: Props) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    loadArchived().then(
      (ingredients) => current && setState({ status: 'loaded', ingredients }),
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
        {t('ingredients.archivedTitle')}
      </Text>
      {state.status === 'failed' && (
        <Text accessibilityRole="alert" style={styles.error}>
          {t('ingredients.loadError')}
        </Text>
      )}
      {state.status === 'loaded' && state.ingredients.length === 0 && (
        <Text style={styles.empty}>{t('ingredients.archivedEmpty')}</Text>
      )}
      {state.status === 'loaded' &&
        state.ingredients.map((ingredient) => (
          <View key={ingredient.id} style={styles.item}>
            <Text style={styles.name}>{ingredient.name}</Text>
            <ArchiveActions
              name={ingredient.name}
              archived
              archiveMessage={t('ingredients.deactivateQuestion', { name: ingredient.name })}
              onReactivate={async (newName) => {
                await reactivate(ingredient.id, newName);
                reload();
              }}
              onDelete={async () => {
                await deletePermanently(ingredient.id);
                reload();
              }}
              deleteBlocked={whereUsed(ingredient)}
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
