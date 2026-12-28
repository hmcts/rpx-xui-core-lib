import { Provider } from '@angular/core';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, MatDateFormats } from '@angular/material/core';
import { MAT_MOMENT_DATE_ADAPTER_OPTIONS, MomentDateAdapter } from '@angular/material-moment-adapter';
import moment from 'moment';

export const CUSTOM_MOMENT_FORMATS: MatDateFormats = {
  parse: { dateInput: 'DD-MM-YYYY HH:mm:ss' },
  display: {
    dateInput: 'DD-MM-YYYY HH:mm:ss',
    monthYearLabel: 'MMMM YYYY',
    dateA11yLabel: 'dddd, MMMM D, YYYY',
    monthYearA11yLabel: 'MMMM YYYY'
  }
};

export const DATE_TIME_PICKER_PROVIDERS: Provider[] = [
  {
    provide: MAT_DATE_FORMATS,
    useFactory: (): MatDateFormats => ({
      parse: { ...CUSTOM_MOMENT_FORMATS.parse },
      display: { ...CUSTOM_MOMENT_FORMATS.display }
    })
  },
  {
    provide: DateAdapter,
    useClass: MomentDateAdapter,
    deps: [MAT_DATE_LOCALE, MAT_MOMENT_DATE_ADAPTER_OPTIONS]
  },
  { provide: MAT_MOMENT_DATE_ADAPTER_OPTIONS, useValue: { useUtc: true } }
];

export interface DateTimeFormatState {
  checkTime: boolean;
  dateTimeEntryFormat: string;
  disableMinute?: boolean;
  enableMeridian: boolean;
  hideMinutes: boolean;
  hideTime: boolean;
  showSeconds: boolean;
  startView: 'month' | 'year' | 'multi-year';
  yearSelection: boolean;
}

export interface DateTimeFormatTranslator {
  hasDate(format: string): boolean;
  hasHours(format: string): boolean;
  hasMinutes(format: string): boolean;
  hasNoDay(format: string): boolean;
  hasNoDayAndMonth(format: string): boolean;
  hasSeconds(format: string): boolean;
  is24Hour(format: string): boolean;
  removeTime(format: string): string;
}

export function updateDateTimeFormatState(
  fieldType: string,
  format: string,
  translator: DateTimeFormatTranslator,
  state: DateTimeFormatState
): string | undefined {
  let momentFormat: string | undefined;
  if (fieldType === 'Date') {
    state.hideTime = true;
    state.checkTime = false;
    state.dateTimeEntryFormat = translator.removeTime(state.dateTimeEntryFormat);
    momentFormat = 'YYYY-MM-DD';
  }

  if (state.checkTime && configureTimeState(format, translator, state)) {
    return momentFormat;
  }

  configureCalendarState(format, translator, state);
  return momentFormat;
}

function configureTimeState(
  format: string,
  translator: DateTimeFormatTranslator,
  state: DateTimeFormatState
): boolean {
  if (translator.hasSeconds(format)) {
    state.showSeconds = true;
    state.hideMinutes = false;
    setMinuteEnabled(state);
    state.hideTime = false;
    setMeridian(format, translator, state);
  }
  if (translator.hasHours(format)) {
    state.hideTime = false;
    setMeridian(format, translator, state);
    return true;
  }
  if (translator.hasMinutes(format)) {
    state.hideMinutes = false;
    setMinuteEnabled(state);
    state.hideTime = false;
    setMeridian(format, translator, state);
    return true;
  }
  return false;
}

function setMinuteEnabled(state: DateTimeFormatState): void {
  if (state.disableMinute !== undefined) {
    state.disableMinute = false;
  }
}

function setMeridian(format: string, translator: DateTimeFormatTranslator, state: DateTimeFormatState): void {
  if (!translator.is24Hour(format)) {
    state.enableMeridian = true;
  }
}

function configureCalendarState(
  format: string,
  translator: DateTimeFormatTranslator,
  state: DateTimeFormatState
): void {
  if (translator.hasDate(format)) {
    return;
  }
  if (translator.hasNoDay(format)) {
    state.startView = 'multi-year';
  }
  if (translator.hasNoDayAndMonth(format)) {
    state.startView = 'multi-year';
    state.yearSelection = true;
  }
}

export function dateBound(value: unknown, previousValue: Date): Date {
  return value instanceof Date && value ? new Date(value) : previousValue;
}

export function setDateControlFromInput(
  input: HTMLInputElement,
  setValue: (value: string) => void,
  entryFormat: string,
  momentFormat: string
): void {
  if (!input.value) {
    setValue('');
    return;
  }

  const enteredValue = input.value;
  const formattedValue = moment(enteredValue, entryFormat, true).format(momentFormat);
  if (formattedValue === 'Invalid date') {
    setValue(enteredValue);
    input.value = enteredValue;
    return;
  }
  setValue(formattedValue);
}
