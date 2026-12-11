import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n';

import { NoticeScreen } from './index';

interface Props {
  isAccepted: () => Promise<boolean>;
  accept: () => Promise<void>;
  children: ReactNode;
}

type Status = 'checking' | 'pending' | 'accepted';

/** Shows the initial notice in place of the app until the user accepts it (FR-001, FR-002). */
export function NoticeGate({ isAccepted, accept, children }: Props) {
  const [status, setStatus] = useState<Status>('checking');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isAcceptedRef = useRef(isAccepted);

  useEffect(() => {
    let current = true;
    isAcceptedRef.current().then(
      (accepted) => current && setStatus(accepted ? 'accepted' : 'pending'),
      // If it cannot be read, ask again: showing the notice twice is harmless.
      () => current && setStatus('pending'),
    );
    return () => {
      current = false;
    };
  }, []);

  async function onAccept() {
    setBusy(true);
    setError(null);
    try {
      await accept();
      setStatus('accepted');
    } catch {
      setError(t('notice.acceptError'));
    } finally {
      setBusy(false);
    }
  }

  if (status === 'accepted') return <>{children}</>;
  if (status === 'checking') {
    return (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <ActivityIndicator accessibilityLabel={t('common.loading')} />
      </View>
    );
  }
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <NoticeScreen onAccept={onAccept} error={error} busy={busy} />
    </SafeAreaView>
  );
}
