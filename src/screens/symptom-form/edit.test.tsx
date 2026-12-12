import { fireEvent, render, screen } from '@testing-library/react-native';

import type { SymptomInput } from '@/domain/symptom';
import type { RecordedTime } from '@/domain/time';
import { t } from '@/i18n';
import type { Symptom } from '@/storage/repositories/symptom-repository';

import { SymptomFormScreen } from './index';

jest.mock('@/components/date-time-field', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    DateTimeField: (props: { value: number; onChange: (utc: number) => void; testID: string }) =>
      createElement(TextInput, {
        testID: props.testID,
        value: String(props.value),
        onChangeText: (text: string) => props.onChange(Number(text)),
      }),
  };
});
jest.mock('@/components/select', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Select: (props: {
      value: string | null;
      onChange: (value: string | null) => void;
      testID: string;
    }) =>
      createElement(TextInput, {
        testID: props.testID,
        value: props.value ?? '',
        onChangeText: (text: string) => props.onChange(text === '' ? null : text),
      }),
  };
});

const utc = (iso: string) => Date.parse(iso);
const NOW = utc('2026-12-12T19:00:00Z');
const toRecordedTime = (instant: number): RecordedTime => ({
  utc: instant,
  tz: 'Europe/Madrid',
  offsetMin: 60,
});

// Fictitious record (CLAUDE.md rule 7).
const SYMPTOM: Symptom = {
  id: 's-1',
  type: 'gas',
  otherDescription: null,
  startedAt: toRecordedTime(utc('2026-12-12T13:00:00Z')),
  localDate: '2026-12-12',
  intensity: 4,
  endedAtUtc: utc('2026-12-12T14:00:00Z'),
  autoClosed: false,
  notes: null,
};

function setup(overrides = {}) {
  const props = {
    initial: SYMPTOM,
    initialTime: toRecordedTime(NOW),
    now: () => NOW,
    toRecordedTime,
    save: jest.fn(async (_input: SymptomInput) => {}),
    onSaved: jest.fn(),
    deleteRecord: jest.fn(async () => {}),
    onDeleted: jest.fn(),
    ...overrides,
  };
  return { props, view: render(<SymptomFormScreen {...props} />) };
}

const button = (name: string) => screen.getByRole('button', { name });

describe('SymptomFormScreen editing (FR-024, FR-026)', () => {
  it('moves the symptom when its start changes to another day', async () => {
    const { props, view } = setup();
    await view;
    const otherDay = utc('2026-12-09T13:00:00Z');
    await fireEvent.changeText(screen.getByTestId('symptom-start'), String(otherDay));
    await fireEvent.changeText(screen.getByTestId('symptom-end'), String(otherDay + 3_600_000));
    await fireEvent.press(button(t('symptomForm.save')));
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ startedAt: toRecordedTime(otherDay) }),
    );
  });

  it('asks before deleting; cancelling keeps the symptom (scenario 5)', async () => {
    const { props, view } = setup();
    await view;
    await fireEvent.press(button(t('symptomForm.delete')));
    expect(screen.getByText(t('symptomForm.deleteQuestion'))).toBeOnTheScreen();
    await fireEvent.press(button(t('confirm.cancel')));
    expect(props.deleteRecord).not.toHaveBeenCalled();
  });

  it('deletes for good when confirmed (scenario 4)', async () => {
    const { props, view } = setup();
    await view;
    await fireEvent.press(button(t('symptomForm.delete')));
    await fireEvent.press(button(t('symptomForm.deleteConfirm')));
    expect(props.deleteRecord).toHaveBeenCalledTimes(1);
    expect(props.onDeleted).toHaveBeenCalledTimes(1);
  });

  it('a new symptom has no delete button', async () => {
    const { view } = setup({ initial: undefined });
    await view;
    expect(screen.queryByRole('button', { name: t('symptomForm.delete') })).toBeNull();
  });
});
