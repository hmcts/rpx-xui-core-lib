import { CommonModule } from '@angular/common';
import { Component, Pipe, PipeTransform } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { OverlayModule } from '@angular/cdk/overlay';
import { A11yModule } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { MAT_DATE_FORMATS, MAT_DATE_LOCALE } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DatetimePickerComponentV22 as DatetimePickerComponent } from '../../projects/core-lib/case/datetime-picker-v22/datetime-picker/datetime-picker.component';
import { CoreDateTimePanelComponent } from '../../projects/core-lib/case/datetime-picker-v22/datetime-picker/core-date-time-panel.component';
import { CoreDateTimeFirstErrorPipe, resolveCoreDateTimeFirstError } from '../../projects/core-lib/case/datetime-picker-v22/datetime-picker/first-error.pipe';
import { CoreDateTimeFieldLabelPipe } from '../../projects/core-lib/case/datetime-picker-v22/datetime-picker/field-label.pipe';
import { FirstErrorPipe } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/utils/first-error.pipe';
import { CaseField, FieldType, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { RpxTranslatePipe } from '@hmcts/rpx-xui-core-lib/i18n';
import moment from 'moment';
import { of } from 'rxjs';
import 'moment/locale/en-gb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { userEvent } from 'vitest/browser';

export const registered = true;

const translatedLabels = new Map<string, string>();

@Component({
  template: '<span class="source">{{ errors | ccdFirstError: fieldLabel }}</span><span class="core">{{ errors | coreDateTimeFirstError: fieldLabel }}</span>',
  standalone: false
})
class FirstErrorPipeHostComponent {
  public errors: ValidationErrors | null = null;
  public fieldLabel = 'Event date';
}

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslatePipe implements PipeTransform {
  transform(value: unknown) {
    return typeof value === 'string' ? (translatedLabels.get(value) ?? value) : value;
  }
}

let fixture: ReturnType<typeof TestBed.createComponent<DatetimePickerComponent>> | undefined;
let firstErrorFixture: ReturnType<typeof TestBed.createComponent<FirstErrorPipeHostComponent>> | undefined;
afterEach(() => {
  fixture?.destroy();
  fixture = undefined;
  firstErrorFixture?.destroy();
  firstErrorFixture = undefined;
  translatedLabels.clear();
});

async function mount(dateTimeEntryFormat = 'DD/MM/YYYY HH:mm:ss', bounds?: { min: Date; max: Date }, caseFieldLabel = true, invalid = false, fieldOverrides: Partial<CaseField> = {}) {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, MatButtonModule, MatDatepickerModule, OverlayModule, A11yModule],
    declarations: [DatetimePickerComponent, CoreDateTimePanelComponent, CoreDateTimeFirstErrorPipe, CoreDateTimeFieldLabelPipe, TranslatePipe],
    providers: [
      provideNoopAnimations(),
      { provide: MAT_DATE_LOCALE, useValue: 'en-GB' },
      FormatTranslatorService,
      { provide: RpxTranslationService, useValue: {
        getTranslation$: (value: string) => of(value),
        getTranslationWithReplacements$: (value: string) => of(value)
      } },
      { provide: RpxTranslatePipe, useValue: { transform: (value: string) => translatedLabels.get(value) ?? value } }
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
    }),
    ...fieldOverrides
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

function overlay(): HTMLElement {
  const result = document.querySelector('.cdk-overlay-pane') as HTMLElement | null;
  expect(result).not.toBeNull();
  return result!;
}

async function openPicker(fixtureRef: NonNullable<typeof fixture>): Promise<void> {
  const button = fixtureRef.nativeElement.querySelector('#eventDate-picker-opener') as HTMLButtonElement;
  await userEvent.click(button);
  fixtureRef.detectChanges();
  await fixtureRef.whenStable();
  fixtureRef.detectChanges();
}

describe('Angular 22 Core DateTimePicker rendered contracts', () => {
  it('retains editor-source first-error ordering and fallback messages', () => {
    expect(resolveCoreDateTimeFirstError(null)).toBeNull();
    expect(resolveCoreDateTimeFirstError({ required: true, pattern: true })).toBe('%FIELDLABEL% is required');
    expect(resolveCoreDateTimeFirstError({ pattern: true, required: true }))
      .toBe('The data entered is not valid for %FIELDLABEL%');
    expect(resolveCoreDateTimeFirstError({ customRule: 'Custom validation message' })).toBe('Custom validation message');
    expect(resolveCoreDateTimeFirstError({ customRule: 'ignored', matDatetimePickerParse: true }))
      .toBe('The date entered is not valid. Please provide a valid date');
  });

  it('translates the field label before replacing it in the selected error message', async () => {
    const translationService = {
      getTranslation$: vi.fn((label: string) => of(label === 'Event date' ? 'Dyddiad y digwyddiad' : label)),
      getTranslationWithReplacements$: vi.fn((phrase: string, replacements: { FIELDLABEL: string }) =>
        of(phrase.replace('%FIELDLABEL%', replacements.FIELDLABEL)))
    };
    await TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [FirstErrorPipeHostComponent, FirstErrorPipe, CoreDateTimeFirstErrorPipe],
      providers: [{ provide: RpxTranslationService, useValue: translationService }]
    }).compileComponents();
    firstErrorFixture = TestBed.createComponent(FirstErrorPipeHostComponent);
    firstErrorFixture.componentInstance.errors = { required: true, pattern: true };
    firstErrorFixture.detectChanges();

    const sourceMessage = firstErrorFixture.nativeElement.querySelector('.source')?.textContent;
    const coreMessage = firstErrorFixture.nativeElement.querySelector('.core')?.textContent;
    expect(sourceMessage).toBe('Dyddiad y digwyddiad is required');
    expect(coreMessage).toBe(sourceMessage);
    expect(translationService.getTranslationWithReplacements$)
      .toHaveBeenCalledWith('%FIELDLABEL% is required', { FIELDLABEL: 'Dyddiad y digwyddiad' });
  });

  it('opens the Core-owned overlay through its accessible trigger', async () => {
    const { fixture: current } = await mount();
    expect(current.nativeElement.querySelector('#eventDate-picker-opener')?.getAttribute('aria-label')).toBe('Choose date and time');
    expect(document.querySelector('.cdk-overlay-pane')).toBeNull();
    await openPicker(current);
    const panel = overlay();
    expect(panel.querySelector('mat-calendar')).not.toBeNull();
    expect(panel.querySelector('input[aria-label="Hour"]')).not.toBeNull();
    expect(panel.querySelector('dialog[aria-modal="true"]')).not.toBeNull();
    expect(panel.contains(document.activeElement)).toBe(true);
    expect(current.nativeElement.querySelector('#eventDate-picker-opener')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('uses the translated accessible name for the date-time trigger', async () => {
    translatedLabels.set('Choose date and time', 'Dewis dyddiad ac amser');
    const { fixture: current } = await mount();
    expect(current.nativeElement.querySelector('#eventDate-picker-opener')?.getAttribute('aria-label'))
      .toBe('Dewis dyddiad ac amser');
    await expect(page.getByRole('button', { name: 'Dewis dyddiad ac amser' })).toBeVisible();
  });

  it('translates the label and optional suffix in the source field-label contract', async () => {
    translatedLabels.set('Event date', 'Dyddiad y digwyddiad');
    translatedLabels.set('Optional', 'Dewisol');
    const { fixture: current } = await mount('DD/MM/YYYY HH:mm:ss', undefined, true, false, { display_context: 'OPTIONAL' });
    expect(current.nativeElement.querySelector('.form-label')?.textContent?.trim())
      .toBe('Dyddiad y digwyddiad (Dewisol)');
    expect(current.nativeElement.querySelector('input')?.getAttribute('aria-labelledby')).toBe('eventDate-label');
  });

  it('keeps pre-translated optional labels and appends the translated suffix', async () => {
    translatedLabels.set('Optional', 'Dewisol');
    const { fixture: current } = await mount('DD/MM/YYYY HH:mm:ss', undefined, true, false, {
      label: 'Label already translated', isTranslated: true, display_context: 'OPTIONAL'
    });
    expect(current.nativeElement.querySelector('.form-label')?.textContent?.trim())
      .toBe('Label already translated (Dewisol)');
  });

  it('translates non-optional display contexts without adding a suffix', async () => {
    translatedLabels.set('Label already translated', 'Label wedi ei gyfieithu');
    const { fixture: current } = await mount('DD/MM/YYYY HH:mm:ss', undefined, true, false, {
      label: 'Label already translated', display_context: 'READONLY'
    });
    expect(current.nativeElement.querySelector('.form-label')?.textContent?.trim()).toBe('Label wedi ei gyfieithu');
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
    await openPicker(current);
    expect(overlay().querySelector('mat-calendar')).not.toBeNull();
    const formats = current.debugElement.injector.get(MAT_DATE_FORMATS);
    expect(formats.parse.dateInput).toBe(openedFormat);
    expect(formats.display.dateInput).toBe(openedFormat);
  });

  it('applies the field minimum and maximum dates to the rendered calendar', async () => {
    const { fixture: current, host } = await mount('DD/MM/YYYY HH:mm:ss', {
      min: new Date('2024-01-10T00:00:00.000'),
      max: new Date('2024-01-20T00:00:00.000')
    });
    await openPicker(current);
    const panel = overlay();
    const dayCell = (day: number) => Array.from(panel.querySelectorAll<HTMLButtonElement>('.mat-calendar-body-cell'))
      .find(cell => cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() === String(day));
    expect(dayCell(9)?.getAttribute('aria-disabled')).toBe('true');
    expect(dayCell(9)?.classList.contains('mat-calendar-body-disabled')).toBe(true);
    expect(dayCell(10)?.getAttribute('aria-disabled')).toBeNull();
    expect(dayCell(10)?.classList.contains('mat-calendar-body-disabled')).toBe(false);
    expect(dayCell(20)?.getAttribute('aria-disabled')).toBeNull();
    expect(dayCell(20)?.classList.contains('mat-calendar-body-disabled')).toBe(false);
    expect(dayCell(21)?.getAttribute('aria-disabled')).toBe('true');
    expect(dayCell(21)?.classList.contains('mat-calendar-body-disabled')).toBe(true);

    await userEvent.keyboard('{Escape}');
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '09/01/2024 12:00:00';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('focusout'));
    expect(host.dateControl.hasError('matDatetimePickerMin')).toBe(true);
    input.value = '21/01/2024 12:00:00';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('focusout'));
    expect(host.dateControl.hasError('matDatetimePickerMax')).toBe(true);
    input.value = '20/01/2024 12:00:00';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('focusout'));
    expect(host.dateControl.valid).toBe(true);
  });

  it('keeps keyboard focus inside the picker dialog and restores it after dismissal', async () => {
    const { fixture: current } = await mount();
    await openPicker(current);
    const panel = overlay();
    const dialog = panel.querySelector('dialog[aria-modal="true"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    for (let index = 0; index < 12; index++) {
      await userEvent.keyboard('{Tab}');
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await userEvent.click(panel.querySelector('.core-date-time-panel__actions button') as HTMLButtonElement);
    await current.whenStable();
    expect(current.nativeElement.querySelector('#eventDate-picker-opener')).toBe(document.activeElement);
  });

  it('discards the draft and restores input focus when the overlay backdrop is clicked', async () => {
    const { fixture: current, host } = await mount();
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    await openPicker(current);
    const panel = overlay();
    await userEvent.fill(panel.querySelector('input[aria-label="Second"]') as HTMLInputElement, '14');
    const backdropElement = document.querySelector('.cdk-overlay-backdrop') as HTMLElement;
    const backdrop = page.elementLocator(backdropElement) as unknown as {
      click(options: { position: { x: number; y: number } }): Promise<void>;
    };
    await backdrop.click({ position: { x: 2, y: 2 } });
    current.detectChanges();
    await current.whenStable();
    expect(document.querySelector('.cdk-overlay-pane')).toBeNull();
    expect(input.value).toBe('15/01/2024 09:10:11');
    expect(host.dateControl.value).toBe('2024-01-15T09:10:11.000');
    expect(current.nativeElement.querySelector('#eventDate-picker-opener')).toBe(document.activeElement);
  });

  it('opens the real picker, renders Monday-first dates, and saves selected date and seconds to the form control', async () => {
    const { fixture: current, host } = await mount();
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('15/01/2024 09:10:11');
    await openPicker(current);
    const panel = overlay();
    const weekdayLabels = Array.from(panel.querySelectorAll('.mat-calendar-table-header th .cdk-visually-hidden'))
      .map(element => element.textContent?.trim().toUpperCase()).filter(Boolean);
    expect(weekdayLabels).toEqual(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']);

    const secondInput = panel.querySelector('input[aria-label="Second"]') as HTMLInputElement;
    expect(secondInput.value).toBe('11');
    await userEvent.fill(secondInput, '14');
    expect(host.dateControl.value).toBe('2024-01-15T09:10:11.000');

    const day20 = Array.from(panel.querySelectorAll<HTMLButtonElement>('.mat-calendar-body-cell'))
      .find(cell => cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() === '20');
    expect(day20).toBeDefined();
    await userEvent.click(day20!);
    expect(host.pickerSelection.format('YYYY-MM-DDTHH:mm:ss')).toBe('2024-01-20T09:10:14');

    const confirm = Array.from(panel.querySelectorAll<HTMLButtonElement>('button'))
      .find(button => button.textContent?.trim() === 'Confirm');
    expect(confirm).toBeDefined();
    await userEvent.click(confirm!);
    current.detectChanges();
    expect(document.querySelector('.cdk-overlay-pane')).toBeNull();
    expect(input.value).toBe('20/01/2024 09:10:14');
    expect(host.dateControl.value).toBe('2024-01-20T09:10:14.000');
    expect(host.formGroup.get('eventDate')?.value).toBe(host.dateControl.value);
  });

  it('applies public spinner steps to the visible draft date and time', async () => {
    const { fixture: current, host } = await mount();
    host.stepSecond = 5;
    host.stepMinute = 3;
    host.stepHour = 2;
    current.detectChanges();
    await openPicker(current);
    const panel = overlay();
    await userEvent.click(panel.querySelector('button[aria-label="Increase second"]') as HTMLButtonElement);
    expect(host.pickerSelection.format('HH:mm:ss')).toBe('09:10:16');
    await userEvent.click(panel.querySelector('button[aria-label="Decrease minute"]') as HTMLButtonElement);
    expect(host.pickerSelection.format('HH:mm:ss')).toBe('09:07:16');
    await userEvent.click(panel.querySelector('button[aria-label="Increase hour"]') as HTMLButtonElement);
    expect(host.pickerSelection.format('HH:mm:ss')).toBe('11:07:16');
  });

  it('hides spinner controls when disabled before opening', async () => {
    const { fixture: current, host } = await mount();
    host.showSpinners = false;
    current.detectChanges();
    await openPicker(current);
    expect(overlay().querySelector('.core-date-time-panel__spinner')).toBeNull();
  });

  it('rejects spinner and confirmation values beyond field bounds', async () => {
    const { fixture: current, host } = await mount('DD/MM/YYYY HH:mm:ss', {
      min: new Date('2024-01-15T09:10:10.000'), max: new Date('2024-01-15T09:10:12.000')
    });
    host.stepSecond = 5;
    current.detectChanges();
    await openPicker(current);
    await userEvent.click(overlay().querySelector('button[aria-label="Increase second"]') as HTMLButtonElement);
    expect(host.pickerSelection.format('HH:mm:ss')).toBe('09:10:11');
    host.applyPickerSelection(moment('2024-01-15T09:10:16.000'));
    expect(host.dateControl.value).toBe('2024-01-15T09:10:11.000');
    expect(host.pickerOpen).toBe(true);
  });

  it('renders touch presentation and the chosen control color', async () => {
    const { fixture: current, host } = await mount();
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    current.nativeElement.style.position = 'fixed';
    current.nativeElement.style.right = '0';
    current.nativeElement.style.bottom = '0';
    host.touchUi = true;
    host.color = 'warn';
    current.detectChanges();
    await openPicker(current);
    const dialog = overlay().querySelector('dialog') as HTMLElement;
    expect(dialog.classList.contains('core-date-time-panel--touch')).toBe(true);
    expect(dialog.classList.contains('core-date-time-panel--warn')).toBe(true);
    expect(getComputedStyle(dialog.querySelector('.govuk-button') as HTMLElement).backgroundColor).toBe('rgb(212, 53, 28)');
    const selected = dialog.querySelector('.mat-calendar-body-selected') as HTMLElement;
    expect(selected).not.toBeNull();
    expect(getComputedStyle(selected).backgroundColor).toBe('rgb(212, 53, 28)');
    const backdrop = document.querySelector('.cdk-overlay-backdrop') as HTMLElement;
    expect(backdrop).not.toBeNull();
    await userEvent.fill(dialog.querySelector('input[aria-label="Second"]') as HTMLInputElement, '14');
    const backdropLocator = page.elementLocator(backdrop) as unknown as {
      click(options: { position: { x: number; y: number } }): Promise<void>;
    };
    await backdropLocator.click({ position: { x: 2, y: 2 } });
    current.detectChanges();
    await current.whenStable();
    expect(document.querySelector('.cdk-overlay-pane')).toBeNull();
    expect(input.value).toBe('15/01/2024 09:10:11');
    expect(host.dateControl.value).toBe('2024-01-15T09:10:11.000');
    expect(current.nativeElement.querySelector('#eventDate-picker-opener')).toBe(document.activeElement);
  });

  it('uses the Material selected-date token for primary picker controls', async () => {
    const originalToken = document.documentElement.style.getPropertyValue('--mat-datepicker-calendar-date-selected-state-background-color');
    document.documentElement.style.setProperty('--mat-datepicker-calendar-date-selected-state-background-color', 'rgb(12, 34, 56)');
    try {
      const { fixture: current } = await mount();
      await openPicker(current);
      const panel = overlay();
      const selected = panel.querySelector('.mat-calendar-body-selected') as HTMLElement;
      const confirm = Array.from(panel.querySelectorAll<HTMLButtonElement>('.govuk-button'))
        .find(button => button.textContent?.trim() === 'Confirm');
      expect(selected).not.toBeNull();
      expect(confirm).toBeDefined();
      expect(getComputedStyle(selected).backgroundColor).toBe('rgb(12, 34, 56)');
      expect(getComputedStyle(confirm!).backgroundColor).toBe('rgb(12, 34, 56)');
    } finally {
      if (originalToken) {
        document.documentElement.style.setProperty('--mat-datepicker-calendar-date-selected-state-background-color', originalToken);
      } else {
        document.documentElement.style.removeProperty('--mat-datepicker-calendar-date-selected-state-background-color');
      }
    }
  });

  it('renders touch panel within viewport bounds', async () => {
    const { fixture: current, host } = await mount();
    current.nativeElement.style.position = 'fixed';
    current.nativeElement.style.right = '0';
    current.nativeElement.style.bottom = '0';
    host.touchUi = true;
    host.color = 'warn';
    current.detectChanges();
    await openPicker(current);
    const dialog = overlay().querySelector('dialog') as HTMLElement;
    const rect = dialog.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(0);
    expect(rect.top).toBeGreaterThanOrEqual(0);
    expect(rect.right).toBeLessThanOrEqual(window.innerWidth);
    expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(Math.abs(rect.left + rect.width / 2 - window.innerWidth / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(rect.top + rect.height / 2 - window.innerHeight / 2)).toBeLessThanOrEqual(1);
  });

  it('normalizes a valid focusOut value to the saved ISO date-time form value', async () => {
    const { fixture: current, host } = await mount();
    const changes: string[] = [];
    host.dateChange.subscribe(value => changes.push(value));
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '23/11/2022 12:34:56';
    input.dispatchEvent(new Event('input'));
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
    input.dispatchEvent(new Event('input'));
    current.detectChanges();
    expect(host.dateControl.value).toBe(enteredValue);
    expect(changes).toEqual([]);
    input.dispatchEvent(new Event('focusout'));
    current.detectChanges();
    expect(input.value).toBe(enteredValue);
    expect(host.dateControl.value).toBe(enteredValue);
    expect(changes).toEqual([enteredValue]);
  });

  it('emits a normalized typed value before focus-out without duplicate output', async () => {
    const { fixture: current, host } = await mount();
    const changes: string[] = [];
    host.dateChange.subscribe(value => changes.push(value));
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '23/11/2022 12:34:56';
    input.dispatchEvent(new Event('input'));
    current.detectChanges();

    expect(changes).toEqual(['2022-11-23T12:34:56.000']);
    expect(host.dateControl.value).toBe('2022-11-23T12:34:56.000');
    expect(host.formGroup.get('eventDate')?.value).toBe(host.dateControl.value);
    input.dispatchEvent(new Event('input'));
    current.detectChanges();
    expect(changes).toEqual(['2022-11-23T12:34:56.000']);
    input.dispatchEvent(new Event('focusout'));
    current.detectChanges();
    expect(changes).toEqual(['2022-11-23T12:34:56.000']);
    expect(host.dateControl.value).toBe('2022-11-23T12:34:56.000');
  });

  it('defers invalid typed text until focus-out', async () => {
    const { fixture: current, host } = await mount();
    const changes: string[] = [];
    host.dateChange.subscribe(change => changes.push(change));
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'not a date';
    input.dispatchEvent(new Event('input'));
    current.detectChanges();
    expect(changes).toEqual([]);

    input.dispatchEvent(new Event('focusout'));
    current.detectChanges();
    expect(changes).toEqual(['not a date']);
    expect(host.dateControl.value).toBe('not a date');

    const wrongFormat = '2024-11-23T12:34:56.000';
    input.value = wrongFormat;
    input.dispatchEvent(new Event('input'));
    current.detectChanges();
    expect(input.value).toBe(wrongFormat);
    expect(host.dateControl.getError('matDatetimePickerParse')).toEqual({ text: wrongFormat });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(changes).toEqual(['not a date']);
    input.dispatchEvent(new Event('focusout'));
    current.detectChanges();
    expect(host.dateControl.value).toBe(wrongFormat);
    expect(changes).toEqual(['not a date', wrongFormat]);

    input.value = '23/11/2024 12:34:56';
    input.dispatchEvent(new Event('input'));
    current.detectChanges();
    expect(host.dateControl.value).toBe(wrongFormat);
    expect(host.dateControl.valid).toBe(true);
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(changes).toEqual(['not a date', wrongFormat, wrongFormat]);

    const invalidStoredValue = { toString() { throw new Error('Unexpected date conversion'); } };
    expect(() => host.dateControl.setValue(invalidStoredValue)).not.toThrow();
    current.detectChanges();
    expect(host.dateControl.getError('matDatetimePickerParse')).toEqual({ text: '' });
    expect(input.value).toBe('');

    host.dateControl.setValue(Number.NaN);
    expect(host.dateControl.getError('matDatetimePickerParse')).toEqual({ text: 'NaN' });
  });

  it('keeps an impossible typed date unnormalized through focus-out', async () => {
    const { fixture: current, host } = await mount();
    const changes: string[] = [];
    host.dateChange.subscribe(change => changes.push(change));
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '31/02/2024 12:34:56';
    input.dispatchEvent(new Event('input'));
    current.detectChanges();

    expect(changes).toEqual([]);
    expect(host.dateControl.value).toBe('31/02/2024 12:34:56');

    input.dispatchEvent(new Event('focusout'));
    current.detectChanges();
    expect(changes).toEqual(['31/02/2024 12:34:56']);
    expect(host.dateControl.value).toBe('31/02/2024 12:34:56');
  });

  it('defers an empty typed value until focus-out', async () => {
    const { fixture: current, host } = await mount();
    const changes: string[] = [];
    host.dateChange.subscribe(change => changes.push(change));
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '';
    input.dispatchEvent(new Event('input'));
    current.detectChanges();
    expect(changes).toEqual([]);

    input.dispatchEvent(new Event('focusout'));
    current.detectChanges();
    expect(changes).toEqual(['']);
    expect(host.dateControl.value).toBe('');
  });

  it('emits the applied picker value without reformatting the input', async () => {
    const { host } = await mount();
    const changes: string[] = [];
    host.dateChange.subscribe(value => changes.push(value));
    host.applyPickerSelection(moment('1799-12-31T09:10:14.000'));
    expect(changes).toEqual([]);
    host.applyPickerSelection(moment('2024-01-20T09:10:14.000'));
    expect(host.dateControl.value).toBe('2024-01-20T09:10:14.000');
    expect(changes).toEqual(['2024-01-20T09:10:14.000']);
  });

  it('keeps the field label visible when caseFieldLabel is false and retains the input accessible name', async () => {
    translatedLabels.set('Event date', 'Dyddiad y digwyddiad');
    const { fixture: current } = await mount('DD/MM/YYYY HH:mm:ss', undefined, false, true);
    current.detectChanges();
    expect(current.nativeElement.querySelector('.form-label')?.textContent?.trim()).toBe('Event date');
    expect(current.nativeElement.querySelector('.form-group-error')).toBeNull();
    expect(current.nativeElement.querySelector('.error-message')).toBeNull();
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.getAttribute('aria-label')).toBe('Dyddiad y digwyddiad');
    const labelledBy = input.getAttribute('aria-labelledby');
    expect(labelledBy).toBeNull();
    await expect.element(page.getByRole('textbox', { name: 'Dyddiad y digwyddiad' })).toBeVisible();
  });

  it('updates its registered form value as the user types', async () => {
    const { fixture: current, host } = await mount('DD/MM/YYYY HH:mm:ss', {
      min: new Date('2024-01-10T00:00:00.000'),
      max: new Date('2024-01-20T00:00:00.000')
    });
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '09/01/2024 12:00:00';
    input.dispatchEvent(new Event('input'));
    current.detectChanges();
    expect(host.dateControl.value).toBe('2024-01-09T12:00:00.000');
    expect(host.formGroup.get('eventDate')?.value).toBe('2024-01-09T12:00:00.000');
    expect(host.dateControl.hasError('matDatetimePickerMin')).toBe(true);

    input.value = '15/01/2024 12:34:56';
    input.dispatchEvent(new Event('input'));
    current.detectChanges();
    expect(host.dateControl.value).toBe('2024-01-15T12:34:56.000');
    expect(host.formGroup.get('eventDate')?.value).toBe('2024-01-15T12:34:56.000');
    expect(host.dateControl.hasError('matDatetimePickerMin')).toBe(false);
  });

  it('formats a confirmed calendar selection with custom separators', async () => {
    const { fixture: current, host } = await mount('DD-MM-YYYY HH+mm+ss');
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    expect(host.dateTimeEntryFormat).toBe('DD-MM-YYYY HH+mm+ss');
    await openPicker(current);
    const panel = overlay();
    const day20 = Array.from(panel.querySelectorAll<HTMLButtonElement>('.mat-calendar-body-cell'))
      .find(cell => cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() === '20');
    expect(day20).toBeDefined();
    await userEvent.click(day20!);
    const confirm = Array.from(panel.querySelectorAll<HTMLButtonElement>('button'))
      .find(button => button.textContent?.trim() === 'Confirm');
    expect(confirm).toBeDefined();
    await userEvent.click(confirm!);
    current.detectChanges();
    expect(input.value).toBe('20-01-2024 09+10+11');
    expect(host.dateControl.value).toBe('2024-01-20T09:10:11.000');
    expect(host.formGroup.get('eventDate')?.value).toBe(host.dateControl.value);
  });

  it('discards draft date and time changes when cancelled or dismissed with Escape', async () => {
    const { fixture: current, host } = await mount();
    const input = current.nativeElement.querySelector('input') as HTMLInputElement;
    await openPicker(current);
    let panel = overlay();
    await userEvent.fill(panel.querySelector('input[aria-label="Second"]') as HTMLInputElement, '14');
    const day20 = Array.from(panel.querySelectorAll<HTMLButtonElement>('.mat-calendar-body-cell'))
      .find(cell => cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() === '20');
    expect(day20).toBeDefined();
    await userEvent.click(day20!);
    await userEvent.click(Array.from(panel.querySelectorAll<HTMLButtonElement>('button'))
      .find(button => button.textContent?.trim() === 'Cancel')!);
    current.detectChanges();
    await current.whenStable();
    expect(document.querySelector('.cdk-overlay-pane')).toBeNull();
    expect(input.value).toBe('15/01/2024 09:10:11');
    expect(host.dateControl.value).toBe('2024-01-15T09:10:11.000');
    expect(current.nativeElement.querySelector('#eventDate-picker-opener')).toBe(document.activeElement);

    await openPicker(current);
    panel = overlay();
    await userEvent.fill(panel.querySelector('input[aria-label="Second"]') as HTMLInputElement, '15');
    await userEvent.keyboard('{Escape}');
    current.detectChanges();
    await current.whenStable();
    expect(document.querySelector('.cdk-overlay-pane')).toBeNull();
    expect(input.value).toBe('15/01/2024 09:10:11');
    expect(host.dateControl.value).toBe('2024-01-15T09:10:11.000');
    expect(current.nativeElement.querySelector('#eventDate-picker-opener')).toBe(document.activeElement);
  });
});
