import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CaseField, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DatePipe, ReadDateFieldComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

export const registered = true;

const SOURCE_DATE = '1800-07-15';
const FORMATTED_DATE = '15 Jul 1800';

let fixture: ComponentFixture<ReadDateFieldComponent> | undefined;

function mountDateField(value: CaseField['value'], fieldId = 'readOnlyDate') {
  fixture = TestBed.createComponent(ReadDateFieldComponent);
  fixture.componentInstance.caseField = {
    id: fieldId,
    label: 'Date',
    display_context: 'OPTIONAL',
    field_type: { id: 'Date', type: 'Date' },
    value
  } as CaseField;
  fixture.componentInstance.formGroup = new FormGroup({});
  fixture.detectChanges();
  return fixture;
}

describe('Toolkit ReadDateFieldComponent parity', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [ReadDateFieldComponent, DatePipe],
      providers: [FormatTranslatorService]
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  it('should render output with date pipe formatting', () => {
    const rendered = mountDateField(SOURCE_DATE);

    expect(rendered.nativeElement.textContent.trim()).toBe(FORMATTED_DATE);
  });

  it('should render empty string value as empty string', () => {
    const rendered = mountDateField('');

    expect(rendered.nativeElement.textContent.trim()).toBe('');
  });

  it('should render undefined value as empty string', () => {
    const rendered = mountDateField(undefined);

    expect(rendered.nativeElement.textContent.trim()).toBe('');
  });

  it('should render null value as empty string', () => {
    const rendered = mountDateField(null);

    expect(rendered.nativeElement.textContent.trim()).toBe('');
  });

  it('should register readonly case field value with form group', () => {
    const fieldId = 'ReadOnlyFieldId';
    const rendered = mountDateField(SOURCE_DATE, fieldId);
    const registeredControl = rendered.componentInstance.formGroup.controls[fieldId];

    expect(registeredControl).toBeDefined();
    expect(registeredControl.value).toBe(SOURCE_DATE);
  });
});
