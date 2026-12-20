import { CommonModule } from '@angular/common';
import { Pipe, PipeTransform } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import {
  NgxMatDatepickerActions,
  NgxMatDatepickerApply,
  NgxMatDatepickerInput,
  NgxMatDatepickerToggle,
  NgxMatDatetimepicker
} from '@ngxmc/datetime-picker';
import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DatetimePickerComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/datetime-picker/datetime-picker.component';
import { CaseField, FieldType, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslatePipe implements PipeTransform { transform(value: unknown) { return value; } }

@Pipe({ name: 'ccdFieldLabel', standalone: false })
class FieldLabelPipe implements PipeTransform { transform(value: { label: string }) { return value.label; } }

@Pipe({ name: 'ccdFirstError', standalone: false })
class ErrorPipe implements PipeTransform { transform(value: unknown) { return value; } }

type PickerFixture = ReturnType<typeof TestBed.createComponent<DatetimePickerComponent>>;
let fixture: PickerFixture | undefined;

afterEach(async () => {
  try {
    if (fixture) {
      try {
        fixture.componentInstance.datetimePicker?.close();
        await fixture.whenStable();
        fixture.destroy();
      } finally {
        fixture.nativeElement.remove();
      }
    }
  } finally {
    fixture = undefined;
    TestBed.resetTestingModule();
  }
});

async function mountPicker(options: { type: 'Date' | 'DateTime'; format: string; value: string | Date }) {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, MatButtonModule, NgxMatDatepickerActions, NgxMatDatepickerApply,
      NgxMatDatepickerInput, NgxMatDatepickerToggle, NgxMatDatetimepicker],
    declarations: [DatetimePickerComponent, TranslatePipe, FieldLabelPipe, ErrorPipe],
    providers: [provideNoopAnimations(), { provide: MAT_DATE_LOCALE, useValue: 'en-GB' }, FormatTranslatorService]
  }).compileComponents();

  fixture = TestBed.createComponent(DatetimePickerComponent);
  const host = fixture.componentInstance;
  const caseField = Object.assign(new CaseField(), {
    id: 'eventDate',
    label: 'Event date',
    isMandatory: true,
    display_context_parameter: `#DATETIMEENTRY(${options.format})`,
    value: options.value,
    field_type: Object.assign(new FieldType(), { id: options.type, type: options.type })
  });
  host.caseField = caseField;
  host.formGroup = new FormGroup({ eventDate: new FormControl(options.value) });
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, host };
}

function visibleCalendarCells(selector: string): HTMLElement[] {
  const overlay = document.querySelector('.cdk-overlay-pane.mat-datepicker-popup');
  expect(overlay).not.toBeNull();
  return Array.from(overlay!.querySelectorAll(selector)) as HTMLElement[];
}

describe('DateTimePicker overlay selection parity', () => {
  it('selects a year, month and day from the visible multi-year picker and updates the owning form', async () => {
    const { fixture: current, host } = await mountPicker({
      type: 'DateTime',
      format: 'DD-MM-YYYY HH:mm:ss',
      value: '2024-01-15T09:10:11.000'
    });
    const initialiseFormat = vi.spyOn(DatetimePickerComponent.prototype, 'setDateTimeFormat');
    // The component's deferred initializer can otherwise normalize an intermediate calendar selection.
    await vi.waitFor(() => expect(initialiseFormat).toHaveBeenCalledOnce(), { timeout: 1_500 });
    initialiseFormat.mockRestore();
    expect(host.dateControl.value).toBe('2024-01-15T09:10:11.000');
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    const toggle = current.nativeElement.querySelector('ngx-mat-datepicker-toggle button') as HTMLButtonElement;

    await userEvent.click(toggle);
    await current.whenStable();
    current.detectChanges();

    const periodButton = visibleCalendarCells('.mat-calendar-period-button')[0];
    await userEvent.click(periodButton);
    await current.whenStable();
    current.detectChanges();

    const year = visibleCalendarCells('ngx-mat-multi-year-view .mat-calendar-body-cell')
      .find(cell => cell.textContent?.trim() === '2025');
    expect(year).toBeDefined();
    await userEvent.click(year!);
    await current.whenStable();
    current.detectChanges();

    const february = visibleCalendarCells('ngx-mat-year-view .mat-calendar-body-cell')
      .find(cell => /february/i.test(cell.getAttribute('aria-label') ?? cell.textContent ?? ''));
    expect(february).toBeDefined();
    await userEvent.click(february!);
    await current.whenStable();
    current.detectChanges();
    expect(visibleCalendarCells('.mat-calendar-period-button')[0].textContent).toMatch(/FEBRUARY\s+2025/i);

    const firstOfFebruary = visibleCalendarCells('ngx-mat-month-view .mat-calendar-body-cell')
      .find(cell => cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() === '1');
    expect(firstOfFebruary).toBeDefined();
    await userEvent.click(firstOfFebruary!);
    await current.whenStable();
    current.detectChanges();
    const overlay = document.querySelector('.cdk-overlay-pane.mat-datepicker-popup');
    const confirm = Array.from(overlay!.querySelectorAll('button'))
      .find(button => button.textContent?.trim() === 'Confirm') as HTMLButtonElement;
    expect(confirm).toBeDefined();
    await userEvent.click(confirm);
    await current.whenStable();
    current.detectChanges();

    expect(input.value).toBe('01-02-2025 09:10:11');
    expect(host.dateControl.value).toBe('2025-02-01T09:10:11.000');
    expect(host.formGroup.get('eventDate')?.value).toBe(host.dateControl.value);
  }, 60_000);

  it('opens a date-only field without a time panel and confirms the configured date format', async () => {
    const { fixture: current, host } = await mountPicker({
      type: 'Date',
      format: 'DD-MM-YYYY HH+mm+ss',
      value: new Date('2024-01-15T00:00:00.000Z')
    });
    expect(host.hideTime).toBe(true);
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    const toggle = current.nativeElement.querySelector('ngx-mat-datepicker-toggle button') as HTMLButtonElement;

    await userEvent.click(toggle);
    await current.whenStable();
    current.detectChanges();

    const overlay = document.querySelector('.cdk-overlay-pane.mat-datepicker-popup');
    expect(overlay).not.toBeNull();
    expect(overlay!.querySelector('ngx-mat-timepicker')).toBeNull();
    expect(overlay!.querySelector('[formControlName="hour"], [formControlName="minute"], [formControlName="second"]')).toBeNull();
    expect(visibleCalendarCells('.mat-calendar-period-button')[0].textContent).toMatch(/JANUARY\s+2024/i);

    const targetDay = visibleCalendarCells('ngx-mat-month-view .mat-calendar-body-cell')
      .find(cell => cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() === '20');
    expect(targetDay).toBeDefined();
    await userEvent.click(targetDay!);
    await current.whenStable();
    current.detectChanges();

    const confirm = Array.from(overlay!.querySelectorAll('button'))
      .find(button => button.textContent?.trim() === 'Confirm') as HTMLButtonElement;
    expect(confirm).toBeDefined();
    await userEvent.click(confirm);
    await current.whenStable();
    current.detectChanges();

    expect(input.value).toBe('20-01-2024 ++');
    expect(host.dateControl.value).toBe('2024-01-20');
    expect(host.formGroup.get('eventDate')?.value).toBe(host.dateControl.value);
  });
});
