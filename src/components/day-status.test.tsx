import { fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';

import { DayStatusBar } from './day-status';

describe('DayStatusBar (FR-022)', () => {
  it('tells the three states apart', async () => {
    const { rerender } = await render(
      <DayStatusBar status="with_symptoms" onMark={jest.fn()} onUnmark={jest.fn()} />,
    );
    expect(screen.getByText(t('day.status.with_symptoms'))).toBeOnTheScreen();

    await rerender(<DayStatusBar status="symptom_free" onMark={jest.fn()} onUnmark={jest.fn()} />);
    expect(screen.getByText(t('day.status.symptom_free'))).toBeOnTheScreen();

    await rerender(<DayStatusBar status="no_data" onMark={jest.fn()} onUnmark={jest.fn()} />);
    expect(screen.getByText(t('day.status.no_data'))).toBeOnTheScreen();
    expect(t('day.status.no_data')).not.toBe(t('day.status.symptom_free'));
  });

  it('marks a day without data', async () => {
    const onMark = jest.fn();
    await render(<DayStatusBar status="no_data" onMark={onMark} onUnmark={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: t('day.mark') }));
    expect(onMark).toHaveBeenCalledTimes(1);
  });

  it('unmarks a symptom-free day', async () => {
    const onUnmark = jest.fn();
    await render(<DayStatusBar status="symptom_free" onMark={jest.fn()} onUnmark={onUnmark} />);
    expect(screen.queryByRole('button', { name: t('day.mark') })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('day.unmark') }));
    expect(onUnmark).toHaveBeenCalledTimes(1);
  });

  it('explains why a day with symptoms cannot be marked (scenario 3)', async () => {
    await render(<DayStatusBar status="with_symptoms" onMark={jest.fn()} onUnmark={jest.fn()} />);
    expect(screen.queryByRole('button', { name: t('day.mark') })).toBeNull();
    expect(screen.getByText(t('day.cannotMark'))).toBeOnTheScreen();
  });
});
