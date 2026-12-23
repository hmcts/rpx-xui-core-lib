import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DatetimePickerComponent, DatetimePickerModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';

export const registered = true;

describe('Editor datetime component', () => {
  it('renders the real editor template and opens the calendar', async () => {
    await TestBed.configureTestingModule({
      imports: [DatetimePickerModule],
      providers: [provideNoopAnimations(), { provide: RpxTranslationService, useValue: { getTranslation$: (value: string) => of(value), getTranslationWithReplacements$: (value: string) => of(value), getTranslationWithYesOrNo$: (value: string) => of(value) } }]
    }).compileComponents();
    const fixture = TestBed.createComponent(DatetimePickerComponent);
    fixture.componentInstance.caseField = Object.assign(new CaseField(), {
      id: 'date', label: 'Date', display_context_parameter: '#DATETIMEENTRY(DD/MM/YYYY)',
      field_type: Object.assign(new FieldType(), { type: 'Date' }), value: ''
    });
    fixture.componentInstance.formGroup = new FormGroup({});
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('#date-picker-opener') as HTMLButtonElement;
    expect(button).not.toBeNull();
    button.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.querySelector('mat-calendar .mat-calendar-body-cell')).not.toBeNull();
    const day = document.querySelector('mat-calendar .mat-calendar-body-active') as HTMLElement;
    day.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const confirm = Array.from(document.querySelectorAll('button')).find(element => element.textContent.trim() === 'Confirm');
    expect(confirm).toBeDefined();
    confirm.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.dateControl.value).toBeTruthy();
    expect(fixture.componentInstance.formGroup.get('date').value).toEqual(fixture.componentInstance.dateControl.value);
  });
});
