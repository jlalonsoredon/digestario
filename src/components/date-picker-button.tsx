import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';

import type { LocalDate } from '@/domain/time';

import { SecondaryButton } from './buttons';

interface Props {
  label: string;
  value: LocalDate;
  maximum: LocalDate;
  onChange: (date: LocalDate) => void;
  testID?: string;
}

/** Midday on the device calendar, so no time zone shift can change the day. */
function toDate(date: LocalDate): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12);
}

function toLocalDate(date: Date): LocalDate {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A button that opens the native Android calendar to pick a day. */
export function DatePickerButton({ label, value, maximum, onChange, testID }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SecondaryButton label={label} onPress={() => setOpen(true)} />
      {open && (
        <DateTimePicker
          testID={testID}
          value={toDate(value)}
          mode="date"
          maximumDate={toDate(maximum)}
          presentation="dialog"
          onChange={(event, date) => {
            if (event.type === 'set' && date) onChange(toLocalDate(date));
            setOpen(false);
          }}
          onDismiss={() => setOpen(false)}
        />
      )}
    </>
  );
}
