import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { DatetimePickerRangeModuleV22 } from '@hmcts/rpx-xui-core-lib/case/date-picker-range-v22';
import { DatetimePickerRangeModuleV20 } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import type { WorkbasketFilterValidationError } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { of } from 'rxjs';

@Component({
  selector: 'test-date-picker-range-v20-host',
  template: '<rpx-date-picker-range-v20 [formGroup]="formGroup"></rpx-date-picker-range-v20>',
  standalone: false
})
class DatePickerRangeV20Host {
  public readonly formGroup = new FormGroup({
    dateFrom: new FormControl(null),
    dateTo: new FormControl(null)
  });
}

@Component({
  selector: 'test-date-picker-range-v22-host',
  template: `<rpx-date-picker-range-v22
    [formGroup]="formGroup" [emptyDateValue]="null" [useFieldIdsForInputs]="true"
    (validationErrors)="validationErrors = $event"></rpx-date-picker-range-v22>`,
  standalone: false
})
class DatePickerRangeV22Host {
  public validationErrors?: WorkbasketFilterValidationError[];
  public readonly formGroup = new FormGroup({
    dateFrom: new FormControl(null),
    dateTo: new FormControl(null)
  });
}

const translationService = {
  getTranslation$: (value: string) => of(value),
  getTranslationWithReplacements$: (value: string) => of(value),
  getTranslationWithYesOrNo$: (value: string) => of(value)
} as unknown as RpxTranslationService;

describe('DatePickerRange rendered parity', () => {
  it('v20 exposes paired DateTime pickers with both field labels', async () => {
    await TestBed.configureTestingModule({
      imports: [DatetimePickerRangeModuleV20],
      declarations: [DatePickerRangeV20Host],
      providers: [{ provide: RpxTranslationService, useValue: translationService }]
    }).compileComponents();

    const fixture = TestBed.createComponent(DatePickerRangeV20Host);
    fixture.detectChanges();

    const range = fixture.nativeElement.querySelector('rpx-date-picker-range-v20') as HTMLElement;
    const pickers = range.querySelectorAll('ccd-datetime-picker');
    const pickerInstances = fixture.debugElement.queryAll(By.css('ccd-datetime-picker'))
      .map(debugElement => debugElement.componentInstance as { dateControl: FormControl; dateChange: { emit(value: string): void } });
    const rangeInstance = fixture.debugElement.query(By.css('rpx-date-picker-range-v20'))
      .componentInstance as { validateDateRange: () => unknown };
    const labels = Array.from(range.querySelectorAll('ccd-datetime-picker input.govuk-input'))
      .map(input => input.getAttribute('aria-label'));

    expect(pickers).toHaveLength(2);
    expect(labels).toEqual(['Date From', 'Date To']);
    expect(fixture.componentInstance.formGroup.get('dateFrom')).not.toBeNull();
    expect(fixture.componentInstance.formGroup.get('dateTo')).not.toBeNull();
    expect(pickerInstances[0].dateControl).toBe(fixture.componentInstance.formGroup.get('dateFrom'));
    expect(pickerInstances[1].dateControl).toBe(fixture.componentInstance.formGroup.get('dateTo'));
    const validateRange = vi.spyOn(rangeInstance, 'validateDateRange');
    pickerInstances[1].dateChange.emit('2024-01-01T00:00:00.000');
    expect(validateRange).toHaveBeenCalledTimes(1);
    expect(Array.from(range.querySelectorAll('.datepicker-open-button')).map(button => button.id))
      .toEqual(['dateFrom-picker-opener', 'dateTo-picker-opener']);
    fixture.destroy();
  });

  it('v22 exposes paired Core-owned DateTime pickers with both field labels', async () => {
    await TestBed.configureTestingModule({
      imports: [DatetimePickerRangeModuleV22],
      declarations: [DatePickerRangeV22Host],
      providers: [{ provide: RpxTranslationService, useValue: translationService }]
    }).compileComponents();

    const fixture = TestBed.createComponent(DatePickerRangeV22Host);
    fixture.detectChanges();

    const range = fixture.nativeElement.querySelector('rpx-date-picker-range-v22') as HTMLElement;
    const pickers = range.querySelectorAll('ccd-datetime-picker');
    const pickerInstances = fixture.debugElement.queryAll(By.css('ccd-datetime-picker'))
      .map(debugElement => debugElement.componentInstance as { dateControl: FormControl; dateChange: { emit(value: string): void } });
    const rangeInstance = fixture.debugElement.query(By.css('rpx-date-picker-range-v22'))
      .componentInstance as { validateDateRange: () => unknown };
    const labels = Array.from(range.querySelectorAll('ccd-datetime-picker input.govuk-input'))
      .map(input => input.getAttribute('aria-label'));

    expect(pickers).toHaveLength(2);
    expect(labels).toEqual(['Date From', 'Date To']);
    expect(Array.from(range.querySelectorAll('ccd-datetime-picker input.govuk-input')).map(input => input.id))
      .toEqual(['dateFrom', 'dateTo']);
    expect(fixture.componentInstance.formGroup.get('dateFrom')).not.toBeNull();
    expect(fixture.componentInstance.formGroup.get('dateTo')).not.toBeNull();
    expect(pickerInstances[0].dateControl).toBe(fixture.componentInstance.formGroup.get('dateFrom'));
    expect(pickerInstances[1].dateControl).toBe(fixture.componentInstance.formGroup.get('dateTo'));
    const validateRange = vi.spyOn(rangeInstance, 'validateDateRange');
    pickerInstances[1].dateChange.emit('2024-01-01T00:00:00.000');
    expect(validateRange).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.validationErrors).toEqual([]);
    const form = fixture.componentInstance.formGroup;
    const [from, to] = Array.from(range.querySelectorAll<HTMLInputElement>('ccd-datetime-picker input.govuk-input'));
    from.value = '02/02/24';
    from.dispatchEvent(new Event('input'));
    to.value = '01/02/24';
    to.dispatchEvent(new Event('input'));
    expect(form.getRawValue()).toEqual({
      dateFrom: '2024-02-02T00:00:00.000', dateTo: '2024-02-01T00:00:00.000'
    });
    to.dispatchEvent(new FocusEvent('focusout'));
    fixture.detectChanges();
    expect(form.hasError('dateRange')).toBe(true);
    expect(to.getAttribute('aria-describedby')?.split(' ')).toContain('dateTo-error');
    to.value = '03/02/24';
    to.dispatchEvent(new Event('input'));
    expect(form.get('dateTo')?.value).toBe('2024-02-03T00:00:00.000');
    expect(form.valid).toBe(true);
    to.value = '';
    to.dispatchEvent(new Event('input'));
    expect(form.get('dateTo')?.value).toBeNull();
    fixture.destroy();
  });

  it('v22 forwards a child parse error and exposes it accessibly without an inverse-range error', async () => {
    await TestBed.configureTestingModule({
      imports: [DatetimePickerRangeModuleV22],
      declarations: [DatePickerRangeV22Host],
      providers: [{ provide: RpxTranslationService, useValue: translationService }]
    }).compileComponents();

    const fixture = TestBed.createComponent(DatePickerRangeV22Host);
    fixture.detectChanges();

    const range = fixture.nativeElement.querySelector('rpx-date-picker-range-v22') as HTMLElement;
    const dateFrom = range.querySelector<HTMLInputElement>('#dateFrom')!;
    const dateTo = range.querySelector<HTMLInputElement>('#dateTo')!;
    const form = fixture.componentInstance.formGroup;
    const enter = (input: HTMLInputElement, value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };

    enter(dateFrom, '02/02/24');
    enter(dateTo, '01/02/24');
    expect(form.hasError('dateRange')).toBe(true);

    enter(dateTo, 'not a date');
    expect(form.controls.dateTo.getError('matDatetimePickerParse')).toEqual({ text: 'not a date' });
    dateTo.dispatchEvent(new FocusEvent('focusout'));
    fixture.detectChanges();

    expect(fixture.componentInstance.validationErrors).toEqual([{
      id: 'dateTo', message: 'Date To is not valid. Please provide a valid date'
    }]);
    expect(form.hasError('dateRange')).toBe(false);
    expect(range.querySelector('#dateTo-error')?.textContent).toContain('Date To is not valid. Please provide a valid date');
    expect(dateTo.getAttribute('aria-invalid')).toBe('true');
    expect(dateTo.getAttribute('aria-describedby')?.split(' ')).toContain('dateTo-error');

    enter(dateTo, '03/02/24');
    fixture.detectChanges();
    expect(form.valid).toBe(true);
    expect(fixture.componentInstance.validationErrors).toEqual([]);
    expect(range.querySelector('#dateTo-error')).toBeNull();
    fixture.destroy();
  });
});
