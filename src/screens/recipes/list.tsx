import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { t } from '@/i18n';
import type { RecipeSummary } from '@/storage/repositories/recipe-repository';

interface Props {
  /** Active recipes, already sorted by name. */
  loadRecipes: () => Promise<RecipeSummary[]>;
  onNew: () => void;
  onOpen: (id: string) => void;
  /** Absent until the deactivated recipes exist (US5). */
  onShowArchived?: () => void;
  /** Absent until the ingredient catalog screen exists (US6). */
  onShowIngredients?: () => void;
}

type State =
  { status: 'loading' } | { status: 'failed' } | { status: 'loaded'; recipes: RecipeSummary[] };

/** US1.1: the user's active recipes, with the way to a new one. */
export function RecipeListScreen(props: Props) {
  const { loadRecipes } = props;
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let current = true;
    loadRecipes().then(
      (recipes) => current && setState({ status: 'loaded', recipes }),
      () => current && setState({ status: 'failed' }),
    );
    return () => {
      current = false;
    };
  }, [loadRecipes]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('recipes.title')}
      </Text>
      <PrimaryButton label={t('recipes.new')} onPress={props.onNew} />

      {state.status === 'failed' && (
        <Text accessibilityRole="alert" style={styles.error}>
          {t('recipes.loadError')}
        </Text>
      )}
      {state.status === 'loaded' && state.recipes.length === 0 && (
        <Text style={styles.empty}>{t('recipes.empty')}</Text>
      )}
      {state.status === 'loaded' && state.recipes.length > 0 && (
        <View>
          {state.recipes.map((recipe) => (
            <Pressable
              key={recipe.id}
              accessibilityRole="button"
              accessibilityLabel={recipe.name}
              onPress={() => props.onOpen(recipe.id)}
              style={styles.item}
            >
              <Text style={styles.itemText}>{recipe.name}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.footer}>
        {props.onShowIngredients && (
          <SecondaryButton label={t('recipes.ingredients')} onPress={props.onShowIngredients} />
        )}
        {props.onShowArchived && (
          <SecondaryButton label={t('recipes.archived')} onPress={props.onShowArchived} />
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  title: { fontSize: 22, fontWeight: '600' },
  empty: { fontSize: 16, color: '#555555' },
  error: { color: '#B3261E', fontSize: 16 },
  item: { minHeight: 48, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  itemText: { fontSize: 16 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
