import { CommonModule } from '@angular/common';
import { DebugElement, getDebugNode, Pipe, PipeTransform } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { MAT_DATE_FORMATS, MAT_DATE_LOCALE } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import {
  NgxMatDatepickerActions,
  NgxMatDatepickerApply,
  NgxMatDatepickerContent,
  NgxMatDatepickerInput,
  NgxMatDatepickerToggle,
  NgxMatDatetimepicker,
  NgxMatTimepickerComponent
} from '@ngxmc/datetime-picker';
import { DatetimePickerComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/datetime-picker/datetime-picker.component';
import { CaseField, FieldType, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import 'moment/locale/en-gb';
import moment, { Moment } from 'moment';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslatePipe implements PipeTransform { transform(value: unknown) { return value; } }

@Pipe({ name: 'ccdFieldLabel', standalone: false })
class FieldLabelPipe implements PipeTransform { transform(value: { label: string }) { return value.label; } }

@Pipe({ name: 'ccdFirstError', standalone: false })
class ErrorPipe implements PipeTransform { transform(value: unknown) { return value; } }

let fixture: ReturnType<typeof TestBed.createComponent<DatetimePickerComponent>> | undefined;
afterEach(() => { fixture?.destroy(); fixture = undefined; });

async function mount(dateTimeEntryFormat = 'DD/MM/YYYY HH:mm:ss', bounds?: { min: Date; max: Date }, caseFieldLabel = true, invalid = false) {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, MatButtonModule, NgxMatDatepickerActions, NgxMatDatepickerApply,
      NgxMatDatepickerInput, NgxMatDatepickerToggle, NgxMatDatetimepicker],
    declarations: [DatetimePickerComponent, TranslatePipe, FieldLabelPipe, ErrorPipe],
    providers: [provideNoopAnimations(), { provide: MAT_DATE_LOCALE, useValue: 'en-GB' }, FormatTranslatorService]
  }).compileComponents();
  fixture = TestBed.createComponent(DatetimePickerComponent);
  const host = fixture.componentInstance;
  const caseField = Object.assign(new CaseField(), {
    id: 'eventDate', label: 'Event date', isMandatory: true, display_context_parameter: `#DATETIMEENTRY(${dateTimeEntryFormat})`,
    value: '2024-01-15T09:10:11.000',
    field_type: Object.assign(new FieldType(), {
      id: 'DateTime',
      type: 'DateTime',
      ...(bounds ? { min: bounds.min, max: bounds.max } : {})
    })
  });
  host.caseField = caseField;
  host.formGroup = new FormGroup({ eventDate: new FormControl(caseField.value) });
  host.caseFieldLabel = caseFieldLabel;
  if (invalid) {
    host.dateControl.setErrors({ matDatetimePickerParse: true });
    host.dateControl.markAsDirty();
  }
  expect(host.caseField).toBe(caseField);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(host.hideTime).toBe(false);
  expect(host.hideMinutes).toBe(false);
  expect(host.showSeconds).toBe(true);
  return { fixture, host };
}

describe('DateTimePicker rendered migration contracts', () => {
  it('opens the overlay through the picker API without using the toggle', async () => {
    const { fixture: current, host } = await mount();
    expect(document.querySelector('.cdk-overlay-pane.mat-datepicker-popup')).toBeNull();

    host.datetimePicker.open();
    current.detectChanges();
    await current.whenStable();

    expect(document.querySelector('.cdk-overlay-pane.mat-datepicker-popup')).not.toBeNull();
  });

  it('applies the current date format when the input receives focus', async () => {
    const { fixture: current, host } = await mount();
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    const focusedFormat = 'YYYY-MM-DD HH:mm:ss';
    host.dateTimeEntryFormat = focusedFormat;

    await userEvent.click(input);
    current.detectChanges();

    const formats = current.debugElement.injector.get(MAT_DATE_FORMATS);
    expect(formats.parse.dateInput).toBe(focusedFormat);
    expect(formats.display.dateInput).toBe(focusedFormat);
  });

  it('applies the current date format when the picker opens', async () => {
    const { fixture: current, host } = await mount();
    const openedFormat = 'YYYY-MM-DD HH:mm:ss';
    host.dateTimeEntryFormat = openedFormat;
    const toggle = current.nativeElement.querySelector('ngx-mat-datepicker-toggle button') as HTMLButtonElement;

    await userEvent.click(toggle);
    current.detectChanges();
    await current.whenStable();

    expect(document.querySelector('.cdk-overlay-pane.mat-datepicker-popup')).not.toBeNull();
    const formats = current.debugElement.injector.get(MAT_DATE_FORMATS);
    expect(formats.parse.dateInput).toBe(openedFormat);
    expect(formats.display.dateInput).toBe(openedFormat);
  });

  it('applies the field minimum and maximum dates to the rendered calendar', async () => {
    const { fixture: current } = await mount('DD/MM/YYYY HH:mm:ss', {
      min: new Date('2024-01-10T00:00:00.000'),
      max: new Date('2024-01-20T00:00:00.000')
    });

    const toggle = current.nativeElement.querySelector('ngx-mat-datepicker-toggle button') as HTMLButtonElement;
    await userEvent.click(toggle);
    current.detectChanges();
    await current.whenStable();

    const overlay = document.querySelector('.cdk-overlay-pane.mat-datepicker-popup');
    expect(overlay).not.toBeNull();
    const dayCell = (day: number) => Array.from(overlay!.querySelectorAll<HTMLButtonElement>('.mat-calendar-body-cell'))
      .find(cell => cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() === String(day));
    expect(dayCell(9)?.getAttribute('aria-disabled')).toBe('true');
    expect(dayCell(9)?.classList.contains('mat-calendar-body-disabled')).toBe(true);
    expect(dayCell(10)?.getAttribute('aria-disabled')).toBeNull();
    expect(dayCell(10)?.classList.contains('mat-calendar-body-disabled')).toBe(false);
    expect(dayCell(20)?.getAttribute('aria-disabled')).toBeNull();
    expect(dayCell(20)?.classList.contains('mat-calendar-body-disabled')).toBe(false);
    expect(dayCell(21)?.getAttribute('aria-disabled')).toBe('true');
    expect(dayCell(21)?.classList.contains('mat-calendar-body-disabled')).toBe(true);
  });

  it('opens the real picker, renders Monday-first dates, and saves selected date and seconds to the form control', async () => {
    const { fixture: current, host } = await mount();
    expect(host.showSeconds).toBe(true);
    expect(host.hideTime).toBe(false);
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('15/01/2024 09:10:11');

    const toggle = current.nativeElement.querySelector('ngx-mat-datepicker-toggle button') as HTMLButtonElement;
    expect(toggle).not.toBeNull();
    toggle.click();
    current.detectChanges();
    await current.whenStable();
    current.detectChanges();

    expect(host.datetimePicker.hideTime).toBe(false);
    expect(host.datetimePicker.showSeconds).toBe(true);
    const overlay = document.querySelector('.cdk-overlay-pane.mat-datepicker-popup');
    expect(overlay).not.toBeNull();
    const weekdayLabels = Array.from(overlay!.querySelectorAll('.mat-calendar-table-header th .cdk-visually-hidden'))
      .map(element => element.textContent?.trim().toUpperCase()).filter(Boolean);
    expect(weekdayLabels)
      .toEqual(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']);
    const timepicker = overlay!.querySelector('ngx-mat-timepicker');
    expect(timepicker).not.toBeNull();
    const secondInput = timepicker!.querySelector('input[formControlName="second"]') as HTMLInputElement;
    expect(secondInput).not.toBeNull();
    expect(secondInput.value).toBe('11');
    const incrementButtons = Array.from(timepicker!.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="expand_less icon"]'
    ));
    expect(incrementButtons).toHaveLength(3);
    const incrementSecond = incrementButtons[2];
    await userEvent.click(incrementSecond);
    await userEvent.click(incrementSecond);
    await userEvent.click(incrementSecond);
    current.detectChanges();
    await vi.waitFor(() => expect(secondInput.value).toBe('14'));
    const timepickerDebug = getDebugNode(timepicker) as DebugElement;
    const timepickerComponent = timepickerDebug.componentInstance as NgxMatTimepickerComponent<Moment>;
    // The timepicker debounces form value changes by 300 ms before updating the picker model.
    await vi.waitFor(() => expect(moment(timepickerComponent.value()).seconds()).toBe(14));
    const pickerContent = overlay!.querySelector('ngx-mat-datepicker-content');
    expect(pickerContent).not.toBeNull();
    const pickerContentDebug = getDebugNode(pickerContent!) as DebugElement;
    const pickerContentComponent = pickerContentDebug.componentInstance as NgxMatDatepickerContent<Moment | null, Moment>;
    await vi.waitFor(() => {
      const pendingDateTime = pickerContentComponent._getSelected() as Moment | null;
      expect(pendingDateTime).not.toBeNull();
      expect(moment(pendingDateTime).seconds()).toBe(14);
    });
    const targetDay = Array.from(overlay!.querySelectorAll<HTMLButtonElement>('.mat-calendar-body-cell'))
      .find(cell => cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() === '20');
    expect(targetDay).not.toBeNull();
    await userEvent.click(targetDay!);
    current.detectChanges();
    await current.whenStable();
    current.detectChanges();
    await vi.waitFor(() => expect(moment(pickerContentComponent._getSelected() as Moment).format('YYYY-MM-DDTHH:mm:ss'))
      .toBe('2024-01-20T09:10:14'));

    const confirm = Array.from(overlay!.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Confirm') as HTMLButtonElement;
    expect(confirm).toBeDefined();
    await userEvent.click(confirm);
    current.detectChanges();
    await current.whenStable();
    current.detectChanges();
    await vi.waitFor(() => expect(document.querySelector('.cdk-overlay-pane.mat-datepicker-popup')).toBeNull());

    await vi.waitFor(() => {
      expect(input.value).toBe('20/01/2024 09:10:14');
      expect(host.dateControl.value).toBe('2024-01-20T09:10:14.000');
      expect(host.formGroup.get('eventDate')?.value).toBe(host.dateControl.value);
    });
  });

  it('normalizes a valid focusOut value to the saved ISO date-time form value', async () => {
    const { fixture: current, host } = await mount();
    const changes: string[] = [];
    host.dateChange.subscribe(value => changes.push(value));
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '23/11/2022 12:34:56';
    input.dispatchEvent(new Event('focusout'));
    current.detectChanges();
    expect(host.dateControl.value).toBe('2022-11-23T12:34:56.000');
    expect(host.formGroup.get('eventDate')?.value).toBe(host.dateControl.value);
    expect(changes).toEqual(['2022-11-23T12:34:56.000']);
  });

  it('preserves single-digit date and time parts that fail the strict entry format', async () => {
    const { fixture: current, host } = await mount();
    const changes: string[] = [];
    host.dateChange.subscribe(value => changes.push(value));
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    const enteredValue = '3/2/2024 9:10:11';
    input.value = enteredValue;
    input.dispatchEvent(new Event('focusout'));
    current.detectChanges();
    expect(input.value).toBe(enteredValue);
    expect(host.dateControl.value).toBe(enteredValue);
    expect(changes).toEqual([enteredValue]);
  });

  it('keeps the field label visible when caseFieldLabel is false and retains the input accessible name', async () => {
    const { fixture: current } = await mount('DD/MM/YYYY HH:mm:ss', undefined, false, true);
    current.detectChanges();
    expect(current.nativeElement.querySelector('.form-label')?.textContent?.trim()).toBe('Event date');
    expect(current.nativeElement.querySelector('.form-group-error')).toBeNull();
    expect(current.nativeElement.querySelector('.error-message')).toBeNull();
    expect(current.nativeElement.querySelector('input')?.getAttribute('aria-label')).toBe('Event date');
  });

  it('formats a confirmed calendar selection with custom separators', async () => {
    const { fixture: current, host } = await mount('DD-MM-YYYY HH+mm+ss');
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    expect(host.dateTimeEntryFormat).toBe('DD-MM-YYYY HH+mm+ss');

    const toggle = current.nativeElement.querySelector('ngx-mat-datepicker-toggle button') as HTMLButtonElement;
    await userEvent.click(toggle);
    current.detectChanges();
    await current.whenStable();

    const overlay = document.querySelector('.cdk-overlay-pane.mat-datepicker-popup') as HTMLElement;
    expect(overlay).not.toBeNull();
    const targetDay = Array.from(overlay.querySelectorAll<HTMLButtonElement>('.mat-calendar-body-cell'))
      .find(cell => cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() === '20');
    expect(targetDay).toBeDefined();
    await userEvent.click(targetDay!);
    current.detectChanges();
    await current.whenStable();

    const confirm = Array.from(overlay.querySelectorAll<HTMLButtonElement>('button'))
      .find(button => button.textContent?.trim() === 'Confirm');
    expect(confirm).toBeDefined();
    await userEvent.click(confirm!);
    current.detectChanges();
    await current.whenStable();

    expect(input.value).toBe('20-01-2024 09+10+11');
    expect(host.dateControl.value).toBe('2024-01-20T09:10:11.000');
    expect(host.formGroup.get('eventDate')?.value).toBe(host.dateControl.value);
  });
});
