import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { t } from '@/i18n';

import { NoticeGate } from './gate';
import { NoticeScreen } from './index';

describe('NoticeScreen (FR-001)', () => {
  it('explains what the app is and is not, and how data is kept', async () => {
    await render(<NoticeScreen onAccept={jest.fn()} />);
    expect(screen.getByText(t('notice.diary'))).toBeOnTheScreen();
    expect(screen.getByText(t('notice.noDiagnosis'))).toBeOnTheScreen();
    expect(screen.getByText(t('notice.privacy'))).toBeOnTheScreen();
  });

  it('accepts with its button', async () => {
    const onAccept = jest.fn();
    await render(<NoticeScreen onAccept={onAccept} />);
    await fireEvent.press(screen.getByRole('button', { name: t('notice.accept') }));
    expect(onAccept).toHaveBeenCalledTimes(1);
  });

  it('is read-only when consulted from the settings', async () => {
    const onBack = jest.fn();
    await render(<NoticeScreen onBack={onBack} />);
    expect(screen.queryByRole('button', { name: t('notice.accept') })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('notice.back') }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('does not use diagnostic wording (FR-036)', async () => {
    await render(<NoticeScreen onAccept={jest.fn()} />);
    const text = [t('notice.diary'), t('notice.noDiagnosis'), t('notice.privacy')].join(' ');
    expect(text).not.toMatch(/eres intolerante|causa|provoca/i);
  });
});

describe('NoticeGate (FR-002)', () => {
  const diary = <Text>diary</Text>;

  it('shows the notice instead of the diary until it is accepted', async () => {
    const accept = jest.fn(async () => {});
    await render(
      <NoticeGate isAccepted={async () => false} accept={accept}>
        {diary}
      </NoticeGate>,
    );
    expect(await screen.findByText(t('notice.noDiagnosis'))).toBeOnTheScreen();
    expect(screen.queryByText('diary')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: t('notice.accept') }));
    expect(accept).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('diary')).toBeOnTheScreen();
  });

  it('goes straight to the diary once accepted', async () => {
    await render(
      <NoticeGate isAccepted={async () => true} accept={jest.fn()}>
        {diary}
      </NoticeGate>,
    );
    expect(await screen.findByText('diary')).toBeOnTheScreen();
    expect(screen.queryByText(t('notice.noDiagnosis'))).toBeNull();
  });

  it('stays on the notice if saving the acceptance fails', async () => {
    const accept = jest.fn(async () => {
      throw new Error('io');
    });
    await render(
      <NoticeGate isAccepted={async () => false} accept={accept}>
        {diary}
      </NoticeGate>,
    );
    await fireEvent.press(await screen.findByRole('button', { name: t('notice.accept') }));
    expect(await screen.findByText(t('notice.acceptError'))).toBeOnTheScreen();
    expect(screen.queryByText('diary')).toBeNull();
  });
});
