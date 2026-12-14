import { fireEvent, render, screen, within } from '@testing-library/react-native';

import type { LocalDate } from '@/domain/time';
import type { TimelineEntry } from '@/components/timeline';
import { formatLocalDate, t } from '@/i18n';

import { DiaryScreen } from './index';

// The native date picker is replaced by a text field: these tests cover the diary, not @expo/ui.
jest.mock('@/components/date-picker-button', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    DatePickerButton: (props: {
      value: string;
      maximum: string;
      onChange: (date: string) => void;
      testID: string;
    }) =>
      createElement(TextInput, {
        testID: props.testID,
        value: props.value,
        accessibilityHint: `max ${props.maximum}`,
        onChangeText: props.onChange,
      }),
  };
});

const TODAY = '2026-12-10';
const MADRID = 60;

// Fictitious entries (CLAUDE.md rule 7).
const entry = (id: string, iso: string, title: string, kind: TimelineEntry['kind']) => ({
  id,
  kind,
  time: { utc: Date.parse(iso), offsetMin: MADRID },
  title,
});

function loader(byDate: Record<LocalDate, TimelineEntry[]> = {}) {
  return jest.fn(async (date: LocalDate) => byDate[date] ?? []);
}

describe('DiaryScreen', () => {
  it('opens on today and loads it', async () => {
    const loadDay = loader();
    await render(<DiaryScreen today={TODAY} loadDay={loadDay} />);
    expect(screen.getByRole('header', { name: t('diary.today') })).toBeOnTheScreen();
    expect(loadDay).toHaveBeenCalledWith(TODAY);
  });

  it('says when a day has nothing recorded', async () => {
    await render(<DiaryScreen today={TODAY} loadDay={loader()} />);
    expect(await screen.findByText(t('diary.empty'))).toBeOnTheScreen();
  });

  it('moves to previous days and back, but never past today', async () => {
    const loadDay = loader();
    await render(<DiaryScreen today={TODAY} loadDay={loadDay} />);
    const next = screen.getByRole('button', { name: t('diary.nextDay') });
    expect(next).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: t('diary.previousDay') }));
    expect(screen.getByRole('header', { name: t('diary.yesterday') })).toBeOnTheScreen();
    expect(loadDay).toHaveBeenLastCalledWith('2026-12-09');

    await fireEvent.press(screen.getByRole('button', { name: t('diary.previousDay') }));
    expect(
      screen.getByRole('header', { name: 'martes, 8 de diciembre de 2026' }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: t('diary.nextDay') }));
    await fireEvent.press(screen.getByRole('button', { name: t('diary.nextDay') }));
    expect(screen.getByRole('header', { name: t('diary.today') })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('diary.nextDay') })).toBeDisabled();
  });

  it('lists the day in a single timeline ordered by time', async () => {
    const loadDay = loader({
      [TODAY]: [
        entry('m2', '2026-12-10T13:00:00Z', 'Lentejas', 'meal'),
        entry('m1', '2026-12-10T07:15:00Z', 'Tostada con tomate', 'meal'),
        entry('s1', '2026-12-10T12:40:00Z', 'Hinchazón', 'symptom'),
      ],
    });
    await render(<DiaryScreen today={TODAY} loadDay={loadDay} />);

    const rows = await screen.findAllByTestId('timeline-entry');
    const texts = rows.map((row) => [
      within(row).getByTestId('timeline-entry-time').props.children,
      within(row).getByTestId('timeline-entry-title').props.children,
    ]);
    expect(texts).toEqual([
      ['08:15', 'Tostada con tomate'],
      ['13:40', 'Hinchazón'],
      ['14:00', 'Lentejas'],
    ]);
    expect(screen.queryByText(t('diary.empty'))).toBeNull();
  });

  it('offers to add a meal', async () => {
    const onAddMeal = jest.fn();
    await render(<DiaryScreen today={TODAY} loadDay={loader()} onAddMeal={onAddMeal} />);
    await fireEvent.press(screen.getByRole('button', { name: t('diary.addMeal') }));
    expect(onAddMeal).toHaveBeenCalledTimes(1);
  });

  it('opens the settings', async () => {
    const onOpenSettings = jest.fn();
    await render(<DiaryScreen today={TODAY} loadDay={loader()} onOpenSettings={onOpenSettings} />);
    await fireEvent.press(screen.getByRole('button', { name: t('diary.settings') }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('opens the recipes from the header, next to the settings (spec 3, FR-001)', async () => {
    const onOpenRecipes = jest.fn();
    await render(
      <DiaryScreen
        today={TODAY}
        loadDay={loader()}
        onOpenSettings={jest.fn()}
        onOpenRecipes={onOpenRecipes}
      />,
    );
    const recipes = screen.getByRole('button', { name: t('diary.recipes') });
    const settings = screen.getByRole('button', { name: t('diary.settings') });
    expect(recipes.parent?.parent).toBe(settings.parent?.parent);
    await fireEvent.press(recipes);
    expect(onOpenRecipes).toHaveBeenCalledTimes(1);
  });

  it('offers to add a symptom', async () => {
    const onAddSymptom = jest.fn();
    await render(<DiaryScreen today={TODAY} loadDay={loader()} onAddSymptom={onAddSymptom} />);
    await fireEvent.press(screen.getByRole('button', { name: t('diary.addSymptom') }));
    expect(onAddSymptom).toHaveBeenCalledTimes(1);
  });

  it('opens an entry when it is pressed', async () => {
    const onOpenEntry = jest.fn();
    const symptom = entry('s-1', '2026-12-10T13:00:00Z', 'Hinchazón · en curso', 'symptom');
    await render(
      <DiaryScreen
        today={TODAY}
        loadDay={loader({ [TODAY]: [symptom] })}
        onOpenEntry={onOpenEntry}
      />,
    );
    await fireEvent.press(await screen.findByRole('button', { name: /Hinchazón · en curso/ }));
    expect(onOpenEntry).toHaveBeenCalledWith(symptom);
  });

  it('reloads the day when the data revision changes', async () => {
    const loadDay = loader();
    const { rerender } = await render(<DiaryScreen today={TODAY} loadDay={loadDay} revision={0} />);
    await screen.findByText(t('diary.empty'));
    await rerender(<DiaryScreen today={TODAY} loadDay={loadDay} revision={1} />);
    expect(loadDay).toHaveBeenCalledTimes(2);
  });

  it('shows a message when the day cannot be loaded', async () => {
    const loadDay = jest.fn(async () => {
      throw new Error('read failed');
    });
    await render(<DiaryScreen today={TODAY} loadDay={loadDay} />);
    expect(await screen.findByText(t('diary.loadError'))).toBeOnTheScreen();
  });

  it('shows the state of the day and lets the user mark and unmark it (FR-019, FR-022)', async () => {
    let status: 'no_data' | 'symptom_free' = 'no_data';
    const loadStatus = jest.fn(async () => status);
    const onMarkSymptomFree = jest.fn(async () => {
      status = 'symptom_free';
    });
    const onUnmarkSymptomFree = jest.fn(async () => {
      status = 'no_data';
    });
    await render(
      <DiaryScreen
        today={TODAY}
        loadDay={loader()}
        loadStatus={loadStatus}
        onMarkSymptomFree={onMarkSymptomFree}
        onUnmarkSymptomFree={onUnmarkSymptomFree}
      />,
    );
    expect(await screen.findByText(t('day.status.no_data'))).toBeOnTheScreen();
    expect(loadStatus).toHaveBeenCalledWith(TODAY);

    await fireEvent.press(screen.getByRole('button', { name: t('day.mark') }));
    expect(onMarkSymptomFree).toHaveBeenCalledWith(TODAY);
    expect(await screen.findByText(t('day.status.symptom_free'))).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: t('day.unmark') }));
    expect(onUnmarkSymptomFree).toHaveBeenCalledWith(TODAY);
    expect(await screen.findByText(t('day.status.no_data'))).toBeOnTheScreen();
  });

  it('explains when marking fails', async () => {
    await render(
      <DiaryScreen
        today={TODAY}
        loadDay={loader()}
        loadStatus={async () => 'no_data'}
        onMarkSymptomFree={async () => {
          throw new Error('io');
        }}
        onUnmarkSymptomFree={jest.fn()}
      />,
    );
    await fireEvent.press(await screen.findByRole('button', { name: t('day.mark') }));
    expect(await screen.findByText(t('day.markError'))).toBeOnTheScreen();
  });

  it('goes to a specific date, never a future one (FR-023)', async () => {
    const loadDay = loader();
    await render(<DiaryScreen today={TODAY} loadDay={loadDay} />);
    const picker = screen.getByTestId('diary-go-to-date');
    expect(picker.props.accessibilityHint).toBe(`max ${TODAY}`);

    await fireEvent.changeText(picker, '2026-11-03');
    expect(
      screen.getByRole('header', { name: formatLocalDate('2026-11-03', TODAY) }),
    ).toBeOnTheScreen();
    expect(loadDay).toHaveBeenCalledWith('2026-11-03');

    await fireEvent.changeText(screen.getByTestId('diary-go-to-date'), '2026-12-25');
    expect(
      screen.getByRole('header', { name: formatLocalDate('2026-11-03', TODAY) }),
    ).toBeOnTheScreen();
    expect(loadDay).not.toHaveBeenCalledWith('2026-12-25');
  });
});
