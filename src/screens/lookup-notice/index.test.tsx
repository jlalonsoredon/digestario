import { fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';

import { LookupNoticeScreen } from './index';

describe('LookupNoticeScreen (FR-017)', () => {
  function setup(overrides = {}) {
    const props = { onAccept: jest.fn(), onReject: jest.fn(), ...overrides };
    return { props, rendering: render(<LookupNoticeScreen {...props} />) };
  }

  it('says what is sent, to whom, and that their server sees the connection', async () => {
    await setup().rendering;
    expect(screen.getByRole('header', { name: t('lookupNotice.title') })).toBeOnTheScreen();
    expect(screen.getByText(t('lookupNotice.what'))).toBeOnTheScreen();
    expect(screen.getByText(t('lookupNotice.server'))).toBeOnTheScreen();
    expect(screen.getByText(t('lookupNotice.choice'))).toBeOnTheScreen();
    expect(t('lookupNotice.what')).toMatch(/código de barras/);
    expect(t('lookupNotice.what')).toMatch(/Open Food Facts/);
  });

  it('accepting and rejecting are separate answers', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fireEvent.press(screen.getByRole('button', { name: t('lookupNotice.accept') }));
    expect(props.onAccept).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: t('lookupNotice.reject') }));
    expect(props.onReject).toHaveBeenCalledTimes(1);
  });

  it('cannot be answered twice while the answer is being saved', async () => {
    await setup({ busy: true }).rendering;
    expect(screen.getByRole('button', { name: t('lookupNotice.accept') })).toBeDisabled();
    expect(screen.getByRole('button', { name: t('lookupNotice.reject') })).toBeDisabled();
  });
});
