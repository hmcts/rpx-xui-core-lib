import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { WritePhoneUKFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { ReadPhoneUKFieldComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

@Pipe({ name: 'ccdFieldLabel', standalone: false })
class FieldLabelStub implements PipeTransform {
  transform(field: CaseField): string { return field?.label ?? ''; }
}

@Pipe({ name: 'ccdFirstError', standalone: false })
class FirstErrorStub implements PipeTransform {
  transform(): string { return ''; }
}

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslationStub implements PipeTransform {
  transform(value: string): string { return value; }
}

const DEFAULT_PHONE = Symbol('default phone');
type PhoneValue = string | null | undefined | typeof DEFAULT_PHONE;

function field(value: PhoneValue): CaseField {
  const selectedValue = value === DEFAULT_PHONE ? '07123456789' : value;
  return Object.assign(new CaseField(), {
    id: 'PersonPhoneNumber', label: 'Contact number', hint_text: 'Include the area code',
    display_context: 'OPTIONAL', field_type: { id: 'PhoneUK', type: 'PhoneUK' }, value: selectedValue
  });
}

async function writer(formGroup = new FormGroup({}), value: PhoneValue = DEFAULT_PHONE) {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [WritePhoneUKFieldComponent, FieldLabelStub, FirstErrorStub, TranslationStub]
  }).compileComponents();
  const fixture = TestBed.createComponent(WritePhoneUKFieldComponent);
  fixture.componentInstance.caseField = field(value);
  fixture.componentInstance.formGroup = formGroup;
  fixture.componentInstance.idPrefix = 'edit_';
  fixture.detectChanges();
  return fixture;
}

async function reader(formGroup?: FormGroup, value?: PhoneValue) {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [ReadPhoneUKFieldComponent]
  }).compileComponents();
  const fixture = TestBed.createComponent(ReadPhoneUKFieldComponent);
  const selectedValue = arguments.length > 1 ? value : DEFAULT_PHONE;
  fixture.componentInstance.caseField = field(selectedValue);
  fixture.componentInstance.formGroup = formGroup;
  fixture.detectChanges();
  return fixture;
}

describe('PhoneUK migration contracts', () => {
  it('renders the supplied read-only phone value', async () => {
    const fixture = await reader();
    expect(fixture.nativeElement.textContent.trim()).toBe('07123456789');
    fixture.destroy();
  });

  it.each([undefined, null])('renders an empty read-only value for %s', async value => {
    const fixture = await reader(undefined, value);
    expect(fixture.nativeElement.textContent.trim()).toBe('');
    fixture.destroy();
  });

  it('registers a read-only value in the supplied form group', async () => {
    const formGroup = new FormGroup({});
    const fixture = await reader(formGroup);
    expect(formGroup.get('PersonPhoneNumber')).toBeInstanceOf(FormControl);
    expect(formGroup.get('PersonPhoneNumber')?.value).toBe('07123456789');
    fixture.destroy();
  });

  it('registers a phone control linked to the field ID and initializes its saved value', async () => {
    const formGroup = new FormGroup({});
    const fixture = await writer(formGroup);
    expect(formGroup.get('PersonPhoneNumber')).toBe(fixture.componentInstance.phoneUkControl);
    expect(fixture.componentInstance.phoneUkControl.value).toBe('07123456789');
    fixture.destroy();
  });

  it('renders an accessible telephone input with the saved value, hint and stable prefixed ID', async () => {
    const fixture = await writer();
    const input = fixture.nativeElement.querySelector('input');
    const label = fixture.nativeElement.querySelector('label');
    expect(input.type).toBe('tel');
    expect(input.id).toBe('edit_PersonPhoneNumber');
    expect(input.value).toBe('07123456789');
    expect(label.getAttribute('for')).toBe(input.id);
    expect(label.textContent).toContain('Contact number');
    expect(fixture.nativeElement.querySelector('.form-hint')?.textContent).toContain('Include the area code');
    fixture.destroy();
  });

  it('keeps typed edits synchronized with the registered case field control', async () => {
    const formGroup = new FormGroup({});
    const fixture = await writer(formGroup);
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    input.value = '02079460000';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(formGroup.get('PersonPhoneNumber')?.value).toBe('02079460000');
    expect(fixture.componentInstance.phoneUkControl.value).toBe('02079460000');
    fixture.destroy();
  });
});
