import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { DomainError } from '@/domain/errors';
import type { SymptomInput } from '@/domain/symptom';
import type { RecordedTime } from '@/domain/time';
import { t } from '@/i18n';
import type { Symptom } from '@/storage/repositories/symptom-repository';

import { SymptomFormScreen } from './index';

// Native pickers are replaced by plain text fields: these tests cover the form, not @expo/ui.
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

const HOUR = 3_600_000;
const utc = (iso: string) => Date.parse(iso);
const NOW = utc('2026-12-10T19:00:00Z');
const START = utc('2026-12-10T13:00:00Z'); // 14:00 in Madrid
const toRecordedTime = (instant: number): RecordedTime => ({
  utc: instant,
  tz: 'Europe/Madrid',
  offsetMin: 60,
});

function setup(overrides: Partial<Parameters<typeof SymptomFormScreen>[0]> = {}) {
  const props = {
    initialTime: toRecordedTime(NOW),
    now: () => NOW,
    toRecordedTime,
    save: jest.fn(async (_input: SymptomInput) => {}),
    onSaved: jest.fn(),
    ...overrides,
  };
  return { props, rendering: render(<SymptomFormScreen {...props} />) };
}

const radio = (name: string) => screen.getByRole('radio', { name });
const intensity = (value: number) =>
  within(screen.getByTestId('symptom-intensity')).getByRole('radio', { name: String(value) });
const pressSave = () =>
  fireEvent.press(screen.getByRole('button', { name: t('symptomForm.save') }));

async function fillBloatingAt14() {
  await fireEvent.changeText(screen.getByTestId('symptom-type'), 'bloating');
  await fireEvent.changeText(screen.getByTestId('symptom-start'), String(START));
  await fireEvent.press(intensity(6));
}

describe('SymptomFormScreen', () => {
  it('starts with the current time, no type and the symptom ongoing', async () => {
    const { rendering } = setup();
    await rendering;
    expect(screen.getByTestId('symptom-start').props.value).toBe(String(NOW));
    expect(screen.getByTestId('symptom-type').props.value).toBe('');
    expect(radio(t('symptomForm.end.ongoing'))).toBeChecked();
  });

  it('saves a symptom with its end time', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fillBloatingAt14();
    await fireEvent.press(radio(t('symptomForm.end.at')));
    await fireEvent.changeText(screen.getByTestId('symptom-end'), String(START + 2.5 * HOUR));
    await pressSave();

    expect(props.save).toHaveBeenCalledWith({
      type: 'bloating',
      otherDescription: '',
      startedAt: toRecordedTime(START),
      intensity: 6,
      end: { kind: 'at', utc: START + 2.5 * HOUR },
      notes: '',
    });
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it('saves the end as a duration', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fillBloatingAt14();
    await fireEvent.press(radio(t('symptomForm.end.duration')));
    await fireEvent.changeText(screen.getByLabelText(t('symptomForm.hours')), '2');
    await fireEvent.changeText(screen.getByLabelText(t('symptomForm.minutes')), '30');
    await pressSave();

    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ end: { kind: 'duration', minutes: 150 } }),
    );
  });

  it('saves an ongoing symptom', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fillBloatingAt14();
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(expect.objectContaining({ end: { kind: 'ongoing' } }));
  });

  it('asks for a description when the type is "other"', async () => {
    const { props, rendering } = setup();
    await rendering;
    expect(screen.queryByLabelText(t('symptomForm.otherDescription'))).toBeNull();
    await fireEvent.changeText(screen.getByTestId('symptom-type'), 'other');
    await fireEvent.press(intensity(3));
    await pressSave();

    expect(screen.getByText(t('error.symptom.otherDescriptionRequired'))).toBeOnTheScreen();
    expect(props.save).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText(t('symptomForm.otherDescription')), 'Pesadez');
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'other', otherDescription: 'Pesadez' }),
    );
  });

  it('requires a type and an intensity', async () => {
    const { props, rendering } = setup();
    await rendering;
    await pressSave();
    expect(screen.getByText(t('error.symptom.typeRequired'))).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('symptom-type'), 'gas');
    await pressSave();
    expect(screen.getByText(t('error.symptom.intensityRequired'))).toBeOnTheScreen();
    expect(props.save).not.toHaveBeenCalled();
  });

  it('does not accept a duration over 72 hours', async () => {
    const { props, rendering } = setup();
    await rendering;
    await fillBloatingAt14();
    await fireEvent.changeText(screen.getByTestId('symptom-start'), String(NOW - 100 * HOUR));
    await fireEvent.press(radio(t('symptomForm.end.duration')));
    await fireEvent.changeText(screen.getByLabelText(t('symptomForm.hours')), '73');
    await pressSave();
    expect(screen.getByText(t('error.symptom.durationTooLong'))).toBeOnTheScreen();
    expect(props.save).not.toHaveBeenCalled();
  });

  it('edits a symptom closed automatically and says so', async () => {
    const autoClosed: Symptom = {
      id: 's-1',
      type: 'bloating',
      otherDescription: null,
      startedAt: toRecordedTime(START - 10 * HOUR),
      localDate: '2026-12-10',
      intensity: 6,
      endedAtUtc: START,
      autoClosed: true,
      notes: null,
    };
    const { props, rendering } = setup({ initial: autoClosed });
    await rendering;

    expect(screen.getByText(t('symptomForm.autoClosedNotice'))).toBeOnTheScreen();
    expect(screen.getByTestId('symptom-type').props.value).toBe('bloating');
    expect(intensity(6)).toBeChecked();
    expect(radio(t('symptomForm.end.at'))).toBeChecked();
    expect(screen.getByTestId('symptom-end').props.value).toBe(String(START));

    await fireEvent.changeText(screen.getByTestId('symptom-end'), String(START - 7 * HOUR));
    await pressSave();
    expect(props.save).toHaveBeenCalledWith(
      expect.objectContaining({ end: { kind: 'at', utc: START - 7 * HOUR } }),
    );
  });

  it('keeps what was written when saving fails', async () => {
    const save = jest.fn(async () => {
      throw new Error('disk full');
    });
    const { props, rendering } = setup({ save });
    await rendering;
    await fillBloatingAt14();
    await fireEvent.changeText(screen.getByLabelText(t('symptomForm.notes')), 'Tras la comida');
    await pressSave();

    expect(await screen.findByText(t('symptomForm.saveError'))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('symptomForm.notes')).props.value).toBe('Tras la comida');
    expect(props.onSaved).not.toHaveBeenCalled();
  });

  it('limits text lengths', async () => {
    const { rendering } = setup();
    await rendering;
    await fireEvent.changeText(screen.getByTestId('symptom-type'), 'other');
    expect(screen.getByLabelText(t('symptomForm.otherDescription')).props.maxLength).toBe(60);
    expect(screen.getByLabelText(t('symptomForm.notes')).props.maxLength).toBe(1000);
  });

  describe('on a day marked as symptom free (FR-021)', () => {
    const conflict = () => new DomainError('symptom.dayMarkedSymptomFree');

    it('warns, and saves removing the mark only if the user confirms', async () => {
      const save = jest
        .fn<Promise<void>, [SymptomInput, { clearSymptomFree: boolean }?]>()
        .mockRejectedValueOnce(conflict())
        .mockResolvedValueOnce(undefined);
      const { props, rendering } = setup({ save });
      await rendering;
      await fillBloatingAt14();
      await pressSave();

      expect(await screen.findByText(t('symptomForm.symptomFreeConflict'))).toBeOnTheScreen();
      expect(props.onSaved).not.toHaveBeenCalled();

      await fireEvent.press(
        screen.getByRole('button', { name: t('symptomForm.symptomFreeConfirm') }),
      );
      expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'bloating' }), {
        clearSymptomFree: true,
      });
      expect(props.onSaved).toHaveBeenCalledTimes(1);
    });

    it('does not save if the user cancels', async () => {
      const save = jest.fn(async () => {
        throw conflict();
      });
      const { props, rendering } = setup({ save });
      await rendering;
      await fillBloatingAt14();
      await pressSave();
      await fireEvent.press(
        await screen.findByRole('button', { name: t('symptomForm.symptomFreeCancel') }),
      );

      expect(save).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(t('symptomForm.symptomFreeConflict'))).toBeNull();
      expect(props.onSaved).not.toHaveBeenCalled();
    });
  });
});
