import { fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';

import { SettingsScreen } from './index';

describe('SettingsScreen', () => {
  function setup() {
    const props = { onShowNotice: jest.fn(), onDeleteAll: jest.fn(), onBack: jest.fn() };
    return { props, rendering: render(<SettingsScreen {...props} />) };
  }

  it('lets the user read the initial notice again (FR-002)', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(screen.getByRole('button', { name: t('settings.notice') }));
    expect(props.onShowNotice).toHaveBeenCalledTimes(1);
  });

  it('leads to deleting all data (FR-028)', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(screen.getByRole('button', { name: t('settings.deleteAll') }));
    expect(props.onDeleteAll).toHaveBeenCalledTimes(1);
  });
});
