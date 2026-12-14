import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ArchiveActions } from '@/components/archive-actions';
import { SecondaryButton } from '@/components/buttons';
import { DomainError } from '@/domain/errors';
import { errorText, t } from '@/i18n';
import type { CatalogEntry } from '@/storage/repositories/ingredient-repository';

interface Props {
  loadActive: () => Promise<CatalogEntry[]>;
  rename: (id: string, name: string) => Promise<void>;
  archive: (id: string) => Promise<void>;
  onShowArchived: () => void;
}

type State =
  { status: 'loading' } | { status: 'failed' } | { status: 'loaded'; ingredients: CatalogEntry[] };

function recipesText(count: number): string {
  if (count === 0) return t('ingredients.recipesNone');
  return count === 1 ? t('ingredients.recipesOne') : t('ingredients.recipesMany', { count });
}

/** US6.1-US6.4: the active catalog, to rename or deactivate an ingredient. */
export function IngredientListScreen({ loadActive, rename, archive, onShowArchived }: Props) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    loadActive().then(
      (ingredients) => current && setState({ status: 'loaded', ingredients }),
      () => current && setState({ status: 'failed' }),
    );
    return () => {
      current = false;
    };
  }, [loadActive, version]);

  const reload = () => setVersion((n) => n + 1);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('ingredients.title')}
      </Text>
      <SecondaryButton label={t('ingredients.archived')} onPress={onShowArchived} />
      {state.status === 'failed' && (
        <Text accessibilityRole="alert" style={styles.error}>
          {t('ingredients.loadError')}
        </Text>
      )}
      {state.status === 'loaded' && state.ingredients.length === 0 && (
        <Text style={styles.muted}>{t('ingredients.empty')}</Text>
      )}
      {state.status === 'loaded' &&
        state.ingredients.map((ingredient) => (
          <CatalogItem
            key={ingredient.id}
            ingredient={ingredient}
            onRename={async (name) => {
              await rename(ingredient.id, name);
              reload();
            }}
            onArchive={async () => {
              await archive(ingredient.id);
              reload();
            }}
          />
        ))}
    </ScrollView>
  );
}

function CatalogItem(props: {
  ingredient: CatalogEntry;
  onRename: (name: string) => Promise<void>;
  onArchive: () => Promise<void>;
}) {
  const { name } = props.ingredient;
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState(name);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    try {
      await props.onRename(newName);
      setRenaming(false);
    } catch (failure) {
      setError(failure instanceof DomainError ? errorText(failure.code) : t('archive.error'));
    }
  }

  return (
    <View style={styles.item}>
      <Text style={styles.name}>{name}</Text>
      <Text style={styles.muted}>{recipesText(props.ingredient.recipes)}</Text>
      {error !== null && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      {renaming ? (
        <View style={styles.rename}>
          <Text style={styles.muted}>{t('ingredients.renameNotice')}</Text>
          <TextInput
            accessibilityLabel={t('ingredients.newName', { name })}
            value={newName}
            onChangeText={setNewName}
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ingredients.saveName')}
            onPress={() => void save()}
            style={styles.action}
          >
            <Text style={styles.actionText}>{t('ingredients.saveName')}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('ingredients.rename', { name })}
          onPress={() => setRenaming(true)}
          style={styles.action}
        >
          <Text style={styles.actionText}>{t('ingredients.renameShort')}</Text>
        </Pressable>
      )}
      <ArchiveActions
        name={name}
        archived={false}
        archiveMessage={t('ingredients.deactivateQuestion', { name })}
        onArchive={props.onArchive}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  title: { fontSize: 24, fontWeight: '600' },
  item: { gap: 4, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 18 },
  muted: { fontSize: 15, color: '#555555' },
  rename: { gap: 4 },
  input: { minHeight: 48, fontSize: 16, borderBottomWidth: 1, borderColor: '#999999' },
  action: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  actionText: { color: '#1F5F8B', fontSize: 16, fontWeight: '600' },
  error: { color: '#B3261E', fontSize: 16 },
});
