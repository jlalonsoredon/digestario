import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { t } from '@/i18n';

import { DataSourcesScreen, OPEN_FOOD_FACTS_URL } from './index';

describe('DataSourcesScreen (FR-030)', () => {
  it('explains where product data comes from, its licence, what is sent and what is kept', async () => {
    await render(<DataSourcesScreen onBack={jest.fn()} />);
    expect(screen.getByRole('header', { name: t('dataSources.title') })).toBeOnTheScreen();
    for (const key of [
      'dataSources.origin',
      'dataSources.licence',
      'dataSources.sent',
      'dataSources.kept',
    ] as const) {
      expect(screen.getByText(t(key))).toBeOnTheScreen();
    }
    expect(t('dataSources.licence')).toMatch(/ODbL/);
    expect(t('dataSources.kept')).toMatch(/borrado completo/);
  });

  it('opens the Open Food Facts website in the browser', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<DataSourcesScreen onBack={jest.fn()} />);
    await fireEvent.press(screen.getByRole('link', { name: t('dataSources.website') }));
    expect(openURL).toHaveBeenCalledWith(OPEN_FOOD_FACTS_URL);
    expect(OPEN_FOOD_FACTS_URL).toBe('https://world.openfoodfacts.org/');
  });

  it('goes back', async () => {
    const onBack = jest.fn();
    await render(<DataSourcesScreen onBack={onBack} />);
    await fireEvent.press(screen.getByRole('button', { name: t('dataSources.back') }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
