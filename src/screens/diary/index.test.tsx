import { fireEvent, render, screen, within } from '@testing-library/react-native';

import type { LocalDate } from '@/domain/time';
import type { TimelineEntry } from '@/components/timeline';
import { t } from '@/i18n';

import { DiaryScreen } from './index';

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
});
