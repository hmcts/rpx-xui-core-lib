import { FormControl, FormGroup } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { MAT_DATE_FORMATS } from '@angular/material/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DatetimePickerComponent, DatetimePickerModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';
import 'moment/locale/en-gb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

export const registered = true;

let fixture: ReturnType<typeof TestBed.createComponent<DatetimePickerComponent>> | undefined;
afterEach(() => { fixture?.destroy(); fixture = undefined; });

async function mount(dateTimeEntryFormat = 'DD/MM/YYYY HH:mm:ss', bounds?: { min: Date; max: Date }, caseFieldLabel = true, invalid = false) {
  await TestBed.configureTestingModule({
    imports: [DatetimePickerModule],
    providers: [
      provideNoopAnimations(),
      { provide: RpxTranslationService, useValue: {
        getTranslation$: (value: string) => of(value),
        getTranslationWithReplacements$: (value: string) => of(value),
        getTranslationWithYesOrNo$: (value: string) => of(value)
      } }
    ]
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
    expect(document.querySelector('.cdk-overlay-pane')).toBeNull();

    host.openPicker();
    current.detectChanges();
    await current.whenStable();

    expect(document.querySelector('.cdk-overlay-pane')).not.toBeNull();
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
    const toggle = current.nativeElement.querySelector('#eventDate-picker-opener') as HTMLButtonElement;

    await userEvent.click(toggle);
    current.detectChanges();
    await current.whenStable();

    expect(document.querySelector('.cdk-overlay-pane')).not.toBeNull();
    const formats = current.debugElement.injector.get(MAT_DATE_FORMATS);
    expect(formats.parse.dateInput).toBe(openedFormat);
    expect(formats.display.dateInput).toBe(openedFormat);
  });

  it('derives parse, display and input formats from the CaseField entry format', async () => {
    const caseFieldFormat = 'DD-MM-YYYY HH:mm:ss';
    const { fixture: current, host } = await mount(caseFieldFormat);
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;

    expect(host.dateTimeEntryFormat).toBe(caseFieldFormat);
    expect(input.value).toBe('15-01-2024 09:10:11');

    const formats = current.debugElement.injector.get(MAT_DATE_FORMATS);
    expect(formats.parse.dateInput).toBe(caseFieldFormat);
    expect(formats.display.dateInput).toBe(caseFieldFormat);
  });

  it('applies the field minimum and maximum dates to the rendered calendar', async () => {
    const { fixture: current } = await mount('DD/MM/YYYY HH:mm:ss', {
      min: new Date('2024-01-10T00:00:00.000'),
      max: new Date('2024-01-20T00:00:00.000')
    });

    const toggle = current.nativeElement.querySelector('#eventDate-picker-opener') as HTMLButtonElement;
    await userEvent.click(toggle);
    current.detectChanges();
    await current.whenStable();

    const overlay = document.querySelector('.cdk-overlay-pane');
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

    const toggle = current.nativeElement.querySelector('#eventDate-picker-opener') as HTMLButtonElement;
    expect(toggle).not.toBeNull();
    toggle.click();
    current.detectChanges();
    await current.whenStable();
    current.detectChanges();

    const overlay = document.querySelector('.cdk-overlay-pane');
    expect(overlay).not.toBeNull();
    const weekdayLabels = Array.from(overlay!.querySelectorAll('.mat-calendar-table-header th .cdk-visually-hidden'))
      .map(element => element.textContent?.trim().toUpperCase()).filter(Boolean);
    expect(weekdayLabels)
      .toEqual(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']);
    const timepicker = overlay!.querySelector('.core-date-time-panel__time');
    expect(timepicker).not.toBeNull();
    const secondInput = timepicker!.querySelector<HTMLInputElement>('input[aria-label="Second"]')!;
    expect(secondInput.value).toBe('11');
    const incrementSecond = timepicker!.querySelector<HTMLButtonElement>('button[aria-label="Increase second"]')!;
    for (let step = 0; step < 3; step++) {
      await userEvent.click(incrementSecond);
    }
    current.detectChanges();
    expect(secondInput.value).toBe('14');
    expect(host.pickerSelection.seconds()).toBe(14);
    expect(host.dateControl.value).toBe('2024-01-15T09:10:11.000');
    const targetDay = Array.from(overlay!.querySelectorAll<HTMLButtonElement>('.mat-calendar-body-cell'))
      .find(cell => cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() === '20');
    expect(targetDay).not.toBeNull();
    await userEvent.click(targetDay!);
    current.detectChanges();
    await current.whenStable();
    current.detectChanges();
    expect(host.pickerSelection.format('YYYY-MM-DDTHH:mm:ss')).toBe('2024-01-20T09:10:14');

    const confirm = Array.from(overlay!.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Confirm') as HTMLButtonElement;
    expect(confirm).toBeDefined();
    await userEvent.click(confirm);
    current.detectChanges();
    await current.whenStable();
    current.detectChanges();
    await vi.waitFor(() => expect(document.querySelector('.cdk-overlay-pane')).toBeNull());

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

    // Toolkit also sets the input directly before focus-out. ISO text is outside the entry format.
    const rawIso = '2022-11-23T12:34:56.789';
    input.value = rawIso;
    input.dispatchEvent(new Event('focusout'));
    current.detectChanges();
    expect(input.value).toBe(rawIso);
    expect(host.dateControl.value).toBe(rawIso);
    expect(host.formGroup.get('eventDate')?.value).toBe(rawIso);
    expect(host.dateControl.getError('matDatetimePickerParse')).toEqual({ text: rawIso });
    expect(changes).toEqual(['2022-11-23T12:34:56.000', rawIso]);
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
    expect(host.dateControl.getError('matDatetimePickerParse')).toEqual({ text: enteredValue });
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

    const toggle = current.nativeElement.querySelector('#eventDate-picker-opener') as HTMLButtonElement;
    await userEvent.click(toggle);
    current.detectChanges();
    await current.whenStable();

    const overlay = document.querySelector('.cdk-overlay-pane') as HTMLElement;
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
