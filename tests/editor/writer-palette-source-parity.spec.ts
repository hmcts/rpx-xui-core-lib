import { CommonModule } from '@angular/common';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  PaletteUtilsModule, WriteEmailFieldComponent, WriteTextAreaFieldComponent, WriteTextFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { of } from 'rxjs';

export const registered = true;

type SimpleWriter = {
  caseField: CaseField;
  formGroup: FormGroup;
  idPrefix: string;
};
type SimpleFieldType = 'Text' | 'TextArea' | 'Email';

const fixtures: ComponentFixture<SimpleWriter>[] = [];

function field(type: SimpleFieldType, value: string, hidden = false): CaseField {
  return Object.assign(new CaseField(), {
    id: 'FieldValue', label: 'Field value', hint_text: 'A saved value', value, hidden,
    display_context: 'OPTIONAL', field_type: { id: type, type }
  });
}

async function mount<T extends SimpleWriter>(
  componentType: Type<T>, type: SimpleFieldType, value: string, hidden = false
): Promise<{ fixture: ComponentFixture<T>; writer: T; form: FormGroup }> {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, PaletteUtilsModule, RpxTranslationPipeModule],
    declarations: [componentType],
    providers: [{ provide: RpxTranslationService, useValue: {
      language: 'en', language$: of('en'), getTranslation$: (label: string) => of(label),
      getTranslationWithReplacements$: (label: string) => of(label)
    } }]
  }).compileComponents();
  const fixture = TestBed.createComponent(componentType);
  const form = new FormGroup({ sibling: new FormControl('keep this value') });
  Object.assign(fixture.componentInstance, {
    caseField: field(type, value, hidden), formGroup: form, idPrefix: 'edit_'
  });
  fixtures.push(fixture as ComponentFixture<SimpleWriter>);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await fixture.whenStable();
  return { fixture, writer: fixture.componentInstance, form };
}

describe('Toolkit simple writer palette source parity', () => {
  afterEach(() => {
    for (const fixture of fixtures.splice(0)) {
      fixture.destroy();
      fixture.nativeElement.remove();
    }
    TestBed.resetTestingModule();
  });

  it('Text registers a new control with the saved field value', async () => {
    const { fixture, writer, form } = await mount(WriteTextFieldComponent, 'Text', 'saved text');
    expect(form.get('FieldValue')).toBe(writer.textControl);
    expect(writer.textControl.value).toBe('saved text');
    expect(form.get('sibling')?.value).toBe('keep this value');
    expect((fixture.nativeElement.querySelector('#edit_FieldValue') as HTMLInputElement | null)?.value).toBe('saved text');
  });

  it('Text renders a label and text input when the field is visible', async () => {
    const { fixture } = await mount(WriteTextFieldComponent, 'Text', 'visible text');
    expect(fixture.nativeElement.querySelector('label')).not.toBeNull();
    expect((fixture.nativeElement.querySelector('#edit_FieldValue') as HTMLInputElement | null)?.type).toBe('text');
  });

  it('Text omits the label and renders a hidden input when the field is hidden', async () => {
    const { fixture } = await mount(WriteTextFieldComponent, 'Text', 'hidden text', true);
    expect(fixture.nativeElement.querySelector('label')).toBeNull();
    expect((fixture.nativeElement.querySelector('#edit_FieldValue') as HTMLInputElement | null)?.type).toBe('hidden');
  });

  it('TextArea registers and renders the saved value through its form control', async () => {
    const { fixture, writer, form } = await mount(WriteTextAreaFieldComponent, 'TextArea', 'saved area');
    const textarea = fixture.nativeElement.querySelector('#edit_FieldValue') as HTMLTextAreaElement;
    expect(form.get('FieldValue')).toBe(writer.textareaControl);
    expect(writer.textareaControl.value).toBe('saved area');
    expect(textarea.value).toBe('saved area');
    textarea.value = 'edited area';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(form.get('FieldValue')?.value).toBe('edited area');
  });

  it('Email registers and renders the saved value through an email input control', async () => {
    const { fixture, writer, form } = await mount(WriteEmailFieldComponent, 'Email', 'saved@example.test');
    const input = fixture.nativeElement.querySelector('#edit_FieldValue') as HTMLInputElement;
    expect(form.get('FieldValue')).toBe(writer.emailControl);
    expect(writer.emailControl.value).toBe('saved@example.test');
    expect(input.type).toBe('email');
    expect(input.value).toBe('saved@example.test');
    input.value = 'edited@example.test';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(form.get('FieldValue')?.value).toBe('edited@example.test');
  });
});
