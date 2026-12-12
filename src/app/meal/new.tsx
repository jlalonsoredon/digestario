import { router } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { deviceRecordedTime } from '@/platform/device-time';
import { MealFormScreen } from '@/screens/meal-form';
import { useRepositories } from '@/storage/repositories';

const SUGGESTION_LIMIT = 5;

export default function NewMealRoute() {
  const { meals, suggestions } = useRepositories();
  const [initialTime] = useState(() => deviceRecordedTime());

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <MealFormScreen
        initialTime={initialTime}
        now={() => Date.now()}
        toRecordedTime={deviceRecordedTime}
        searchSuggestions={(text) => suggestions.search(text, SUGGESTION_LIMIT)}
        hideSuggestion={(name) => suggestions.hide(name)}
        save={async (input) => {
          await meals.create(input);
        }}
        onSaved={() => router.back()}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}
