import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadCaseLinkFieldComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CaseReferencePipe } from '@hmcts/rpx-xui-core-lib/case/reference';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

export const registered = true;

const RAW_CASE_REFERENCE = '1234123412341238';
const FORMATTED_CASE_REFERENCE = '1234-1234-1234-1238';
const CASE_LINK_VALUE = { CaseReference: RAW_CASE_REFERENCE };

let fixture: ComponentFixture<ReadCaseLinkFieldComponent> | undefined;

function mountCaseLink(value: CaseField['value'], fieldId = 'aCaseLink') {
  fixture = TestBed.createComponent(ReadCaseLinkFieldComponent);
  fixture.componentInstance.caseField = {
    id: fieldId,
    label: 'A case link',
    field_type: { id: 'CaseLink', type: 'Complex' },
    value,
    display_context: 'READONLY'
  } as CaseField;
  fixture.componentInstance.formGroup = new FormGroup({});
  fixture.detectChanges();
  return fixture;
}

describe('Toolkit ReadCaseLinkFieldComponent parity', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [ReadCaseLinkFieldComponent, CaseReferencePipe]
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
  });

  it('render provided reference as link', () => {
    const rendered = mountCaseLink(CASE_LINK_VALUE);
    const link = rendered.nativeElement.querySelector('a') as HTMLAnchorElement | null;

    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe(`/v2/case/${RAW_CASE_REFERENCE}`);
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.textContent?.trim()).toBe(FORMATTED_CASE_REFERENCE);
  });

  it('render undefined value as empty string', () => {
    const rendered = mountCaseLink(undefined);

    expect(rendered.nativeElement.textContent.trim()).toBe('');
    expect(rendered.nativeElement.querySelector('a')).toBeNull();
  });

  it('render null value as empty string', () => {
    const rendered = mountCaseLink(null);

    expect(rendered.nativeElement.textContent.trim()).toBe('');
    expect(rendered.nativeElement.querySelector('a')).toBeNull();
  });

  it('should register readonly case field value with form group', () => {
    const fieldId = 'ReadOnlyFieldId';
    const rendered = mountCaseLink(CASE_LINK_VALUE, fieldId);
    const registeredControl = rendered.componentInstance.formGroup.controls[fieldId];

    expect(registeredControl).toBeDefined();
    expect(registeredControl.value).toEqual(CASE_LINK_VALUE);
  });
});
