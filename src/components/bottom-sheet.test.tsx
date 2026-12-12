import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler, Text } from 'react-native';

import { t } from '@/i18n';

import { BottomSheet, settleSheet } from './bottom-sheet';

describe('settleSheet: where the panel goes when released (spec 2, FR-037)', () => {
  it.each([
    // [from, dy, vy, to]
    ['compact', -80, 0, 'expanded'], // dragged up far enough
    ['compact', -10, -1, 'expanded'], // flicked up
    ['compact', -20, 0, 'compact'], // a small drag stays
    ['compact', 20, 0, 'compact'],
    ['compact', 120, 0, 'dismiss'], // dragged down: closed
    ['compact', 10, 1, 'dismiss'], // flicked down
    ['expanded', 120, 0, 'compact'], // down from the full sheet: compact first
    ['expanded', 10, 1, 'compact'],
    ['expanded', 20, 0, 'expanded'],
    ['expanded', -100, -1, 'expanded'],
  ] as const)('from %s, dy %d, vy %d → %s', (position, dy, vy, expected) => {
    expect(settleSheet({ position, dy, vy })).toBe(expected);
  });
});

describe('BottomSheet (spec 2, FR-037, FR-038)', () => {
  let backPress: (() => boolean) | null = null;
  beforeEach(() => {
    backPress = null;
    jest.restoreAllMocks();
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      backPress = handler as () => boolean;
      return { remove: jest.fn() };
    });
  });

  function setup(withBody = true) {
    const onDismiss = jest.fn();
    const rendering = render(
      <BottomSheet header={<Text>Cabecera</Text>} onDismiss={onDismiss}>
        {withBody ? <Text>Contenido completo</Text> : null}
      </BottomSheet>,
    );
    return { onDismiss, rendering };
  }

  it('folded, shows the header; the content under it reaches screen readers only when slid up', async () => {
    await setup().rendering;
    expect(screen.getByText('Cabecera')).toBeOnTheScreen();
    expect(
      screen.getByText('Contenido completo', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Contenido completo')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: t('sheet.expand') }));
    expect(screen.getByText('Contenido completo')).toBeOnTheScreen();
  });

  it('its bar is also a button to see the full sheet and back (screen readers)', async () => {
    await setup().rendering;
    await fireEvent.press(screen.getByRole('button', { name: t('sheet.expand') }));
    const collapse = screen.getByRole('button', { name: t('sheet.collapse') });
    expect(collapse).toBeExpanded();
    await fireEvent.press(collapse);
    expect(screen.getByRole('button', { name: t('sheet.expand') })).toBeOnTheScreen();
  });

  it('without more content there is nothing to expand', async () => {
    await setup(false).rendering;
    expect(screen.queryByRole('button', { name: t('sheet.expand') })).toBeNull();
  });

  it('Back folds the full sheet first, then closes it', async () => {
    const { onDismiss, rendering } = setup();
    await rendering;
    await fireEvent.press(screen.getByRole('button', { name: t('sheet.expand') }));

    let handled = false;
    await act(async () => {
      handled = backPress?.() ?? false;
    });
    expect(handled).toBe(true);
    expect(onDismiss).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: t('sheet.expand') })).toBeOnTheScreen();

    await act(async () => {
      handled = backPress?.() ?? false;
    });
    expect(handled).toBe(true);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
