import { router } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { deviceRecordedTime } from '@/platform/device-time';
import { SymptomFormScreen } from '@/screens/symptom-form';
import { useRepositories } from '@/storage/repositories';

export default function NewSymptomRoute() {
  const { symptoms } = useRepositories();
  const [initialTime] = useState(() => deviceRecordedTime());

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <SymptomFormScreen
        initialTime={initialTime}
        now={() => Date.now()}
        toRecordedTime={deviceRecordedTime}
        save={async (input, options) => {
          await symptoms.create(input, options);
        }}
        onSaved={() => router.back()}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}
