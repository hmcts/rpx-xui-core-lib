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

  it('should set the range to the start and end of the selected days', () => {
    setup().normaliseDateRange();

    expect(component.formGroup.getRawValue()).toEqual({
      dateFrom: '2026-11-01T00:00:00.000',
      dateTo: '2026-11-16T23:59:59.999'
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
