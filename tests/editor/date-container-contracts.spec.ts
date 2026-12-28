import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { CaseField, FieldType, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DateInputComponent, DateInputModule } from '@hmcts/rpx-xui-core-lib/case/editor-date';
import { CaseFieldService, DatetimePickerComponent, DatetimePickerModule, PaletteUtilsModule, WriteDateContainerFieldComponent, WriteDateFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldTypeSanitiser, FormValueService, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { MAT_DATE_FORMATS } from '@angular/material/core';
import { CUSTOM_MOMENT_FORMATS } from '@hmcts/rpx-xui-core-lib/case/datetime-picker-shared';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

export const registered = true;

@Component({ standalone: false, template: '<ccd-write-date-container-field [caseField]="field" [formGroup]="form" />' })
class DateContainerHost {
  field = Object.assign(new CaseField(), { id: 'eventDate', label: 'Event date', display_context: 'OPTIONAL',
    value: '2024-05-06', field_type: Object.assign(new FieldType(), { id: 'Date', type: 'Date' }) });
  control = new FormControl('2024-05-06', Validators.required);
  safe = new FormControl('Keep this note');
  form = new FormGroup({ eventDate: this.control, safe: this.safe });
}

let fixture: ComponentFixture<DateContainerHost> | undefined;
afterEach(() => { fixture?.destroy(); fixture = undefined; });

async function mount(type: 'Date' | 'DateTime', format?: string, stabilize = true) {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, PaletteUtilsModule, DateInputModule, DatetimePickerModule, RpxTranslationPipeModule],
    declarations: [DateContainerHost, WriteDateContainerFieldComponent, WriteDateFieldComponent],
    providers: [provideNoopAnimations(), provideCoreMarkdown(), FormatTranslatorService, CaseFieldService,
      { provide: RpxTranslationService, useValue: {
        language$: new BehaviorSubject('en'),
        language: 'en',
        getTranslation$: (value: string) => of(value),
        getTranslationWithReplacements$: (value: string) => of(value),
        getTranslationWithYesOrNo$: (value: string) => of(value)
      } }]
  }).compileComponents();
  fixture = TestBed.createComponent(DateContainerHost);
  const host = fixture.componentInstance;
  host.field.field_type = Object.assign(new FieldType(), { id: type, type });
  const initialValue = type === 'DateTime' ? '2024-05-06T13:14:15.000' : '2024-05-06';
  host.field.value = initialValue;
  host.control.setValue(initialValue);
  host.field.display_context_parameter = format ? `#DATETIMEENTRY(${format})` : undefined;
  expect(host.field.dateTimeEntryFormat).toBe(format ?? null);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  if (stabilize) {
    await fixture.whenStable();
    fixture.detectChanges();
  }
  return { fixture, host };
}

function assertOwner(host: DateContainerHost, control: FormControl) {
  expect(control).toBe(host.control);
  expect(host.form.controls.eventDate).toBe(host.control);
  expect(host.form.controls.safe).toBe(host.safe);
  expect(host.safe.value).toBe('Keep this note');
  expect(host.control.hasValidator(Validators.required)).toBe(true);
}

function submitted(host: DateContainerHost) {
  return new FormValueService(new FieldTypeSanitiser()).sanitise(structuredClone(host.form.getRawValue()));
}

describe('Date container public composition', () => {
  it('dispatches an ordinary Date to the real native writer and preserves edited parent controls and submission', async () => {
    const { fixture, host } = await mount('Date');
    expect(fixture.debugElement.query(By.directive(DatetimePickerComponent))).toBeNull();
    const writer = fixture.debugElement.query(By.directive(WriteDateFieldComponent)).componentInstance as WriteDateFieldComponent;
    const date = fixture.debugElement.query(By.directive(DateInputComponent)).componentInstance as DateInputComponent;
    assertOwner(host, writer.dateControl);
    expect(date.isDateTime).toBe(false);
    const day = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.form-group-day input')!;
    expect(day.value).toBe('06');
    day.value = '07';
    day.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(host.control.value).toBe('2024-05-07');
    expect(submitted(host)).toEqual({ eventDate: '2024-05-07', safe: 'Keep this note' });
  });

  it('keeps the native DateTime branch and time fields when no entry format is supplied', async () => {
    const { fixture, host } = await mount('DateTime');
    expect(fixture.debugElement.query(By.directive(DatetimePickerComponent))).toBeNull();
    const writer = fixture.debugElement.query(By.directive(WriteDateFieldComponent)).componentInstance as WriteDateFieldComponent;
    const date = fixture.debugElement.query(By.directive(DateInputComponent)).componentInstance as DateInputComponent;
    assertOwner(host, writer.dateControl);
    expect(date.isDateTime).toBe(true);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector<HTMLInputElement>('.form-group-hour input')!.value).toBe('13');
    expect(root.querySelector<HTMLInputElement>('.form-group-minute input')!.value).toBe('14');
    expect(root.querySelector<HTMLInputElement>('.form-group-second input')!.value).toBe('15');
    expect(host.control.value).toBe('2024-05-06T13:14:15.000');
    expect(submitted(host)).toEqual({ eventDate: '2024-05-06T13:14:15.000', safe: 'Keep this note' });
  });

  for (const scenario of [
    { type: 'Date', hideTime: true, format: 'DD/MM/YYYY HH:mm:ss' },
    { type: 'DateTime', hideTime: false, format: 'DD/MM/YYYY HH:mm:ss' }
  ] as const) {
    it(`dispatches a formatted ${scenario.type} to the real picker without replacing the owning controls`, async () => {
      const { fixture, host } = await mount(scenario.type, scenario.format);
      expect(fixture.debugElement.query(By.directive(WriteDateFieldComponent))).toBeNull();
      const picker = fixture.debugElement.query(By.directive(DatetimePickerComponent)).componentInstance as DatetimePickerComponent;
      assertOwner(host, picker.dateControl);
      expect(picker.hideTime).toBe(scenario.hideTime);
      expect((fixture.nativeElement as HTMLElement).querySelector('#eventDate-picker-opener')).not.toBeNull();
      const expected = scenario.type === 'DateTime' ? '2024-05-06T13:14:15.000' : '2024-05-06';
      expect(host.control.value).toBe(expected);
      expect(submitted(host)).toEqual({ eventDate: expected, safe: 'Keep this note' });

      host.control.disable();
      fixture.detectChanges();
      const input = fixture.nativeElement.querySelector('#eventDate-input') as HTMLInputElement;
      const opener = fixture.nativeElement.querySelector('#eventDate-picker-opener') as HTMLButtonElement;
      expect(input.disabled).toBe(true);
      expect(opener.disabled).toBe(true);
      picker.inputChanged('01/02/2025');
      picker.openPicker();
      expect(host.control.value).toBe(expected);
      expect(picker.pickerOpen).toBe(false);
      host.control.enable();
      fixture.detectChanges();
      expect(input.disabled).toBe(false);
      expect(opener.disabled).toBe(false);
    });
  }

  it('Datetime picker owns an isolated date-format object for each component', async () => {
    const { fixture } = await mount('DateTime', 'DD/MM/YYYY HH:mm');
    const picker = fixture.debugElement.query(By.directive(DatetimePickerComponent));
    const formats = picker.injector.get(MAT_DATE_FORMATS);

    expect(formats).not.toBe(CUSTOM_MOMENT_FORMATS);
    expect(formats.parse).not.toBe(CUSTOM_MOMENT_FORMATS.parse);
    expect(formats.display).not.toBe(CUSTOM_MOMENT_FORMATS.display);
    expect(CUSTOM_MOMENT_FORMATS.parse.dateInput).toBe('DD-MM-YYYY HH:mm:ss');
    expect(CUSTOM_MOMENT_FORMATS.display.dateInput).toBe('DD-MM-YYYY HH:mm:ss');
  });

  it('Datetime picker gives each calendar day a readable accessible label', async () => {
    const { fixture } = await mount('DateTime', 'DD/MM/YYYY HH:mm');
    const opener = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('#eventDate-picker-opener')!;
    await userEvent.click(opener);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const dayCell = Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-pane .mat-calendar-body-cell'))
      .find(cell => cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() === '6');
    expect(dayCell?.getAttribute('aria-label')).toBe('Monday, May 6, 2024');
  });

  it('Datetime picker translates its input accessible name instead of exposing a pipe expression', async () => {
    const { fixture } = await mount('DateTime', 'DD/MM/YYYY HH:mm');
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.datepicker-container input')!;
    const root = fixture.nativeElement as HTMLElement;
    const label = root.querySelector(`#${input.getAttribute('aria-labelledby')}`);
    const description = root.querySelector(`#${input.getAttribute('aria-describedby')}`);

    expect(input.getAttribute('aria-label')).toBe('Event date');
    expect(label?.textContent).toContain('Event date');
    expect(description?.textContent).not.toContain('| rpxTranslate');
    expect(description?.textContent).toContain('DD/MM/YYYY HH:mm');
    expect(description?.textContent).toContain('Please enter a date and time in the format');
  });

  it('Datetime picker cancels its deferred formatting and status subscription on destroy', async () => {
    const { fixture } = await mount('DateTime', 'DD/MM/YYYY HH:mm', false);
    const picker = fixture.debugElement.query(By.directive(DatetimePickerComponent)).componentInstance as DatetimePickerComponent;
    const setFormat = vi.spyOn(picker, 'setDateTimeFormat');
    const statusChanges = picker.dateControl.statusChanges as unknown as { observers: unknown[] };
    const valueChanges = picker.dateControl.valueChanges as unknown as { observers: unknown[] };

    expect(statusChanges.observers).toHaveLength(1);
    expect(valueChanges.observers).toHaveLength(1);
    fixture.destroy();
    expect(statusChanges.observers).toHaveLength(0);
    expect(valueChanges.observers).toHaveLength(0);
    expect(picker.dateControl.hasValidator(Validators.required)).toBe(true);
    await new Promise(resolve => setTimeout(resolve, 1050));
    expect(setFormat).not.toHaveBeenCalled();
  });
});
