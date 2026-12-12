import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { deviceRecordedTime } from '@/platform/device-time';
import { SymptomFormScreen } from '@/screens/symptom-form';
import { useRepositories } from '@/storage/repositories';
import type { Symptom } from '@/storage/repositories/symptom-repository';

/** Edits or deletes a saved symptom, e.g. to close it or correct an automatic close. */
export default function EditSymptomRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { symptoms } = useRepositories();
  const [symptom, setSymptom] = useState<Symptom | null | undefined>(undefined);
  const [initialTime] = useState(() => deviceRecordedTime());

  useEffect(() => {
    let current = true;
    symptoms.get(id).then(
      (found) => current && setSymptom(found),
      () => current && setSymptom(null),
    );
    return () => {
      current = false;
    };
  }, [id, symptoms]);

  useEffect(() => {
    if (symptom === null) router.back();
  }, [symptom]);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      {symptom ? (
        <SymptomFormScreen
          initial={symptom}
          initialTime={initialTime}
          now={() => Date.now()}
          toRecordedTime={deviceRecordedTime}
          save={async (input, options) => {
            await symptoms.update(symptom.id, input, options);
          }}
          onSaved={() => router.back()}
          onCancel={() => router.back()}
          deleteRecord={() => symptoms.delete(symptom.id)}
          onDeleted={() => router.back()}
        />
      ) : (
        <ActivityIndicator style={{ flex: 1 }} />
      )}
    </SafeAreaView>
  );
}
