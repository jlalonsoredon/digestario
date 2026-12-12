import { fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';

import { SettingsScreen } from './index';

describe('SettingsScreen', () => {
  function setup(overrides = {}) {
    const props = {
      onShowNotice: jest.fn(),
      onDeleteAll: jest.fn(),
      onBack: jest.fn(),
      lookupsEnabled: false,
      onChangeLookups: jest.fn(),
      onShowDataSources: jest.fn(),
      ...overrides,
    };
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

  it('shows and changes whether Open Food Facts lookups are on (spec 2, FR-018)', async () => {
    const { props, rendering } = setup({ lookupsEnabled: false });
    await rendering;
    const toggle = screen.getByRole('switch', { name: t('settings.lookups') });
    expect(toggle).not.toBeChecked();
    await fireEvent(toggle, 'valueChange', true);
    expect(props.onChangeLookups).toHaveBeenCalledWith(true);
  });

  it('shows the lookups as on when enabled', async () => {
    await setup({ lookupsEnabled: true }).rendering;
    expect(screen.getByRole('switch', { name: t('settings.lookups') })).toBeChecked();
  });

  it('leads to the data sources (spec 2, FR-030)', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(screen.getByRole('button', { name: t('settings.dataSources') }));
    expect(props.onShowDataSources).toHaveBeenCalledTimes(1);
  });
});
