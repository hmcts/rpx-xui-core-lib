import { FormControl, FormGroup } from '@angular/forms';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DatePickerRangeComponent } from '../../projects/core-lib/case/workbasket-filters/date-picker-range.component';

export const registered = true;

describe('DatePickerRangeComponent Toolkit source parity', () => {
  let component: DatePickerRangeComponent;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setup(dateFrom: unknown = '2026-11-01', dateTo: unknown = '2026-11-16') {
    component = new DatePickerRangeComponent();
    component.formGroup = new FormGroup({
      dateFrom: new FormControl(dateFrom),
      dateTo: new FormControl(dateTo)
    });
    return component;
  }

  function localDate(value: string): { day: string; year: number } {
    const date = new Date(value);
    const pad = (part: number) => String(part).padStart(2, '0');
    return {
      day: `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
      year: date.getFullYear()
    };
  }

  it('should set the range to the start and end of the selected days', () => {
    setup().normaliseDateRange();

    expect(component.formGroup.getRawValue()).toEqual({
      dateFrom: '2026-11-01T00:00:00.000',
      dateTo: '2026-11-16T23:59:59.999'
    });
  });

  it('should use the local calendar day of offset-bearing ISO values for range boundaries', () => {
    const dateFrom = '2026-01-01T00:30:00+14:00';
    const dateTo = '2026-01-01T23:30:00-12:00';
    const fromDay = localDate(dateFrom).day;
    const toDay = localDate(dateTo).day;

    expect([fromDay, toDay].some(day => day !== '2026-01-01')).toBe(true);

    setup(dateFrom, dateTo).normaliseDateRange();

    expect(component.formGroup.getRawValue()).toEqual({
      dateFrom: `${fromDay}T00:00:00.000`,
      dateTo: `${toDay}T23:59:59.999`
    });
  });

  it('should zero-pad years below 1000 after offset normalization', () => {
    const date = '0099-07-01T12:00:00Z';
    const day = localDate(date).day;

    setup(date, date).normaliseDateRange();

    expect(component.formGroup.getRawValue()).toEqual({
      dateFrom: `${day}T00:00:00.000`,
      dateTo: `${day}T23:59:59.999`
    });
    expect(day).toMatch(/^0099-/);
  });

  it('should leave offset values unchanged when local conversion leaves the four-digit year range', () => {
    const dateFrom = '0000-01-01T00:30:00+14:00';
    const dateTo = '9999-12-31T23:30:00-12:00';
    const fromDate = localDate(dateFrom);
    const toDate = localDate(dateTo);
    const fromIsOutOfRange = fromDate.year < 0 || fromDate.year > 9999;
    const toIsOutOfRange = toDate.year < 0 || toDate.year > 9999;

    expect(fromIsOutOfRange || toIsOutOfRange).toBe(true);

    setup(dateFrom, dateTo).normaliseDateRange();

    expect(component.formGroup.getRawValue()).toEqual({
      dateFrom: fromIsOutOfRange ? dateFrom : `${fromDate.day}T00:00:00.000`,
      dateTo: toIsOutOfRange ? dateTo : `${toDate.day}T23:59:59.999`
    });
  });

  it('should preserve lexical-day normalization for offset-free timestamps', () => {
    setup('2026-01-01T23:30:00', '2026-01-01T00:30:00').normaliseDateRange();

    expect(component.formGroup.getRawValue()).toEqual({
      dateFrom: '2026-01-01T00:00:00.000',
      dateTo: '2026-01-01T23:59:59.999'
    });
  });

  it('should reset both date controls', () => {
    setup();
    const emitted: unknown[] = [];
    component.validationErrors.subscribe(errors => emitted.push(errors));

    component.reset();

    expect(component.formGroup.getRawValue()).toEqual({ dateFrom: null, dateTo: null });
    expect(emitted.at(-1)).toEqual([]);
  });

  it('should leave empty, missing and invalid controls unchanged when normalising', () => {
    component = setup('', '2026-13-40');

    component.normaliseDateRange();
    expect(component.formGroup.getRawValue()).toEqual({ dateFrom: '', dateTo: '2026-13-40' });

    component.formGroup.removeControl('dateTo');
    expect(() => component.normaliseDateRange()).not.toThrow();
    expect(component.formGroup.getRawValue()).toEqual({ dateFrom: '' });
  });

  it('should leave a malformed date unchanged and report it as invalid', () => {
    setup('tt/12/26', '');

    component.normaliseDateRange();

    expect(component.formGroup.getRawValue()).toEqual({ dateFrom: 'tt/12/26', dateTo: '' });
    expect(component.validateDateRange()).toEqual([
      { id: 'dateFrom', message: 'Date From is not valid. Please provide a valid date' }
    ]);
  });

  it('should identify its range controls', () => {
    expect(DatePickerRangeComponent.isRangeControl('dateFrom')).toBe(true);
    expect(DatePickerRangeComponent.isRangeControl('dateTo')).toBe(true);
    expect(DatePickerRangeComponent.isRangeControl('dynamicField')).toBe(false);
  });

  it('should allow validation before the date controls are registered', () => {
    component = setup();
    component.formGroup = new FormGroup({});

    expect(component.validateDateRange()).toEqual([]);
    expect(component.formGroup.errors).toBeNull();
  });

  it('should flag and emit an error when Date To is older than Date From', () => {
    setup('2026-11-16', '2026-11-01');
    const emitted: unknown[] = [];
    component.validationErrors.subscribe(errors => emitted.push(errors));

    const errors = component.validateDateRange();

    expect(errors).toEqual([{
      id: 'dateTo',
      message: DatePickerRangeComponent.DATE_RANGE_ERROR_MESSAGE
    }]);
    expect(component.formGroup.hasError(DatePickerRangeComponent.DATE_RANGE_ERROR)).toBe(true);
    expect(emitted.at(-1)).toEqual(errors);
  });

  it('should allow Date To to be the same as Date From', () => {
    setup('2026-11-16', '2026-11-16');

    expect(component.validateDateRange()).toEqual([]);
    expect(component.formGroup.hasError(DatePickerRangeComponent.DATE_RANGE_ERROR)).toBe(false);
  });

  it('should clear only the range error when the range is corrected', () => {
    setup();
    component.formGroup.setErrors({ existingError: true, dateRange: DatePickerRangeComponent.DATE_RANGE_ERROR_MESSAGE });

    component.validateDateRange();

    expect(component.formGroup.errors).toEqual({ existingError: true });
  });

  it('should report a non-empty invalid date even when the picker has not attached a parse error', () => {
    setup('', 'x');

    expect(component.validateDateRange()).toEqual([
      { id: 'dateTo', message: 'Date To is not valid. Please provide a valid date' }
    ]);
  });

  it('should report picker errors against the named date fields on the range', () => {
    setup();
    component.formGroup.get('dateFrom')?.setErrors({ matDatetimePickerParse: true });
    component.formGroup.get('dateTo')?.setErrors({ matDatetimePickerMin: true });

    expect(component.validateDateRange()).toEqual([
      { id: 'dateFrom', message: 'Date From is not valid. Please provide a valid date' },
      { id: 'dateTo', message: 'Date To is older than the minimum date allowed' }
    ]);
  });

  it('should report a maximum date error against the named date field on the range', () => {
    setup();
    component.formGroup.get('dateTo')?.setErrors({ matDatetimePickerMax: true });

    expect(component.validateDateRange()).toEqual([
      { id: 'dateTo', message: 'Date To is later than the maximum date allowed' }
    ]);
  });

  it('should not add an inverted-range error when a date control already has a picker error', () => {
    setup('2026-11-16', '2026-11-01');
    component.formGroup.get('dateTo')?.setErrors({ matDatetimePickerMax: true });

    expect(component.validateDateRange()).toEqual([
      { id: 'dateTo', message: 'Date To is later than the maximum date allowed' }
    ]);
    expect(component.formGroup.hasError(DatePickerRangeComponent.DATE_RANGE_ERROR)).toBe(false);
  });
});
