import { FormControl } from '@angular/forms';
import { DateInputComponent } from '@hmcts/rpx-xui-core-lib/case/editor-date';
import { describe, expect, it } from 'vitest';

export const registered = true;

describe('Editor date input legacy contracts', () => {
  it('date input reports mandatory and partial values through the legacy validator', () => {
    const component = new DateInputComponent();
    component.mandatory = true;
    const control = new FormControl('');
    expect(component.validate(control)).toEqual({ required: 'This field is required' });
    component.isDateTime = true;
    component.ngOnInit();
    expect([component.displayHour, component.displayMinute, component.displaySecond]).toEqual(['00', '00', '00']);
    expect(component.validate(control)).toBeUndefined();

    component.mandatory = false;
    control.setValue('');
    expect(component.validate(control)).toBeUndefined();
    component.writeValue('');
    component.writeValue('2024--');
    expect([component.displayMonth, component.displayDay]).toEqual(['', '']);
    component.writeValue('2024-02-03T::');
    expect([component.displayHour, component.displayMinute, component.displaySecond]).toEqual(['', '', '']);
    component.writeValue('-05-2016');
    expect([component.displayYear, component.displayMonth, component.displayDay]).toEqual(['', '05', '2016']);
    control.setValue('-05-2016');
    expect(component.validate(control)).toEqual({ pattern: 'Date is not valid' });
    control.setValue('2024/02/29');
    expect(component.validate(control)).toEqual({ pattern: 'Date is not valid' });
    control.setValue('2024-02-29');
    expect(component.validate(control)).toBeUndefined();
  });

  it('date input write and callback preserve the legacy padded value', () => {
    const component = new DateInputComponent();
    component.isDateTime = true;
    component.writeValue('2024-2-3T4:5:6.789Z');
    expect([component.displayYear, component.displayMonth, component.displayDay]).toEqual(['2024', '2', '3']);
    expect([component.displayHour, component.displayMinute, component.displaySecond]).toEqual(['4', '5', '6']);

    const changed: string[] = [];
    component.registerOnChange((value: string) => changed.push(value));
    component.dayChange('9');
    component.monthChange('10');
    component.yearChange('2025');
    component.hourChange('7');
    component.minuteChange('8');
    component.secondChange('9');
    expect(changed).toEqual([
      '2024-02-09T04:05:06.000',
      '2024-10-09T04:05:06.000',
      '2025-10-09T04:05:06.000',
      '2025-10-09T07:05:06.000',
      '2025-10-09T07:08:06.000',
      '2025-10-09T07:08:09.000'
    ]);

    const partial = new DateInputComponent();
    partial.isDateTime = true;
    partial.registerOnChange((value: string) => changed.push(value));
    partial.dayChange('1');
    expect(changed.at(-1)).toBe('--01T::.000');
  });

  it('date input retains legacy touched callback and destruction behavior', () => {
    const component = new DateInputComponent();
    component.formControl = new FormControl('');
    const changed: string[] = [];
    let touchedCallbackCalled = false;
    component.registerOnChange((value: string) => changed.push(value));
    component.registerOnTouched(() => { touchedCallbackCalled = true; });

    component.inputFocus();
    component.touch();
    expect(component.formControl.touched).toBe(false);
    component.writeValue('2024-01-02');
    component.isTouched = true;
    component.touch();
    expect(component.formControl.touched).toBe(true);
    expect(changed).toEqual(['2024-01-02']);
    expect(touchedCallbackCalled).toBe(false);

    component.ngOnDestroy();
    expect(component.validate(new FormControl('invalid'))).toBeUndefined();
  });

  it('Toolkit date input produces stable field part ids for date and non-date parent ids', () => {
    const component = new DateInputComponent();
    component.id = 'startDate';
    expect([component.dayId(), component.monthId(), component.yearId()]).toEqual([
      'startDate-day', 'startDate-month', 'startDate-year'
    ]);

    component.id = 'start';
    expect([component.dayId(), component.monthId(), component.yearId()]).toEqual([
      'start-day', 'start-month', 'start-year'
    ]);
  });

  it('Toolkit DateInput accepts the pinned 1900 boundary and rejects years outside its supported range', () => {
    const component = new DateInputComponent();
    component.mandatory = false;

    expect(component.validate(new FormControl('2018-04-09T08:02:27.542'))).toBeUndefined();
    expect(component.validate(new FormControl('1900-01-01T00:00:00.000'))).toBeUndefined();
    expect(component.validate(new FormControl('1891-12-31T12:59:59.999'))).toEqual({ pattern: 'Date is not valid' });
    expect(component.validate(new FormControl('2100-01-01T00:00:00.000'))).toEqual({ pattern: 'Date is not valid' });
    expect(component.validate(new FormControl('x'))).toEqual({ pattern: 'Date is not valid' });
  });

  it('Toolkit DateInput distinguishes optional null from mandatory null validation', () => {
    const component = new DateInputComponent();
    component.mandatory = false;
    expect(component.validate(new FormControl(null))).toBeUndefined();

    component.mandatory = true;
    expect(component.validate(new FormControl(null))).toEqual({ required: 'This field is required' });
    expect(component.validate(new FormControl(''))).toEqual({ required: 'This field is required' });
  });
});
