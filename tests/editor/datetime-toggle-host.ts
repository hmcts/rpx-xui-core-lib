import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DatetimePickerModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';

@Component({
  standalone: true,
  imports: [DatetimePickerModule],
  template: '<ccd-datetime-picker [caseField]="field" [formGroup]="form"></ccd-datetime-picker>'
})
class DateToggleHost {
  readonly field = Object.assign(new CaseField(), {
    id: 'date', label: 'Date', display_context_parameter: '#DATETIMEENTRY(DD/MM/YYYY)',
    field_type: Object.assign(new FieldType(), { type: 'Date' }), value: ''
  });
  readonly form = new FormGroup({});
}

let fixture: ComponentFixture<DateToggleHost>;

export async function createDatetimeToggleHost() {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [DateToggleHost],
    providers: [provideNoopAnimations(), { provide: RpxTranslationService, useValue: { getTranslation$: (value: string) => of(value), getTranslationWithReplacements$: (value: string) => of(value), getTranslationWithYesOrNo$: (value: string) => of(value) } }]
  }).compileComponents();
  fixture = TestBed.createComponent(DateToggleHost);
  document.body.appendChild(fixture.nativeElement);
  fixture.autoDetectChanges();
  return fixture;
}

export function refreshDatetimeToggleHost() {
  fixture.detectChanges();
}
