import { Linking, Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { SecondaryButton } from '@/components/buttons';
import { t } from '@/i18n';

export const OPEN_FOOD_FACTS_URL = 'https://world.openfoodfacts.org/';

interface Props {
  onBack: () => void;
}

/** Attribution and what the lookups send and keep (spec 2, FR-030; ODbL). */
export function DataSourcesScreen({ onBack }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('dataSources.title')}
      </Text>
      <Text style={styles.body}>{t('dataSources.origin')}</Text>
      <Text style={styles.body}>{t('dataSources.licence')}</Text>
      <Text style={styles.body}>{t('dataSources.sent')}</Text>
      <Text style={styles.body}>{t('dataSources.kept')}</Text>
      {/* The system browser opens the page: the app itself makes no connection here. */}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('dataSources.website')}
        onPress={() => void Linking.openURL(OPEN_FOOD_FACTS_URL)}
        style={styles.link}
      >
        <Text style={styles.linkText}>{t('dataSources.website')}</Text>
      </Pressable>
      <SecondaryButton label={t('dataSources.back')} onPress={onBack} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24, gap: 16, alignItems: 'flex-start' },
  title: { fontSize: 24, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 24 },
  link: { minHeight: 48, justifyContent: 'center' },
  linkText: { color: '#1F5F8B', fontSize: 17, textDecorationLine: 'underline' },
});
