import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  FieldLabelPipe, FirstErrorPipe, WriteDynamicListFieldComponent,
  WriteDynamicMultiSelectListFieldComponent, WriteDynamicRadioListFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldReadModule, FieldTypeSanitiser, FormValueService, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslatePipe, RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { of } from 'rxjs';

export const registered = true;

type DynamicType = 'DynamicList' | 'DynamicRadioList' | 'DynamicMultiSelectList';
const options = () => [{ code: 'a', label: 'Alpha' }, { code: 'b', label: 'Beta' }, { code: 'c', label: 'Cymru' }];

function field(type: DynamicType, id: string, value: unknown, listItems = options()): CaseField {
  const result = Object.assign(new CaseField(), {
    id, label: id, field_type: { id: type, type }, display_context: 'OPTIONAL'
  });
  result.list_items = listItems;
  result.value = value;
  return result;
}

@Component({ standalone: false, providers: [RpxTranslatePipe], template: `
  <ccd-write-dynamic-list-field [caseField]="dropdown" [formGroup]="form" idPrefix="primary_" />
  <ccd-write-dynamic-radio-list-field [caseField]="radio" [formGroup]="form" [parent]="radioParent" idPrefix="primary_" />
  <ccd-write-dynamic-multi-select-list-field [caseField]="multi" [formGroup]="form" idPrefix="primary_" />
  <ccd-write-dynamic-list-field [caseField]="otherDropdown" [formGroup]="other" idPrefix="other_" />
  <ccd-write-dynamic-radio-list-field [caseField]="otherRadio" [formGroup]="other" idPrefix="other_" />
` })
class DynamicWriterHost {
  dropdown = field('DynamicList', 'choice', 'a');
  radio = field('DynamicRadioList', 'direction', 'b');
  radioParent?: FormGroup;
  multi = field('DynamicMultiSelectList', 'choices', [options()[1]]);
  otherDropdown = field('DynamicList', 'choice', 'c');
  otherRadio = field('DynamicRadioList', 'direction', 'c');
  form = new FormGroup<Record<string, FormControl>>({ safe: new FormControl('Cadw’r testun') });
  other = new FormGroup<Record<string, FormControl>>({ safe: new FormControl('Other form') });
}

async function mount(configure: (host: DynamicWriterHost) => void = () => {}): Promise<ComponentFixture<DynamicWriterHost>> {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, RpxTranslationPipeModule, FieldReadModule],
    declarations: [DynamicWriterHost, WriteDynamicListFieldComponent, WriteDynamicRadioListFieldComponent,
      WriteDynamicMultiSelectListFieldComponent, FieldLabelPipe, FirstErrorPipe],
    providers: [provideRouter([]), provideCoreMarkdown(), {
      provide: RpxTranslationService, useValue: { getTranslation$: (value: string) => of(value) }
    }]
  }).compileComponents();
  const fixture = TestBed.createComponent(DynamicWriterHost);
  configure(fixture.componentInstance);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

function serialise(host: DynamicWriterHost): Record<string, unknown> {
  const payload = { data: structuredClone(host.form.getRawValue()) };
  new FormValueService(new FieldTypeSanitiser()).sanitiseDynamicLists([host.dropdown, host.radio, host.multi], payload);
  return payload.data;
}

function choose(fixture: ComponentFixture<DynamicWriterHost>, kind: 'dropdown' | 'radio', code: string): void {
  const element = fixture.nativeElement as HTMLElement;
  if (kind === 'dropdown') {
    const select = element.querySelector<HTMLSelectElement>('#primary_choice')!;
    select.selectedIndex = Array.from(select.options).findIndex(option => option.textContent === options().find(item => item.code === code)?.label);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    element.querySelector<HTMLInputElement>(`#primary_direction_${code}`)!.click();
  }
  fixture.detectChanges();
}

describe('Dynamic writer real control contracts', () => {
  afterEach(() => TestBed.resetTestingModule());

  for (const kind of ['dropdown', 'radio'] as const) {
    it(`keeps the ${kind} raw code and options ahead of conflicting formatted data`, async () => {
      const fixture = await mount(host => {
        host[kind].formatted_value = { value: { code: 'c', label: 'Formatted choice' }, list_items: [{ code: 'formatted', label: 'Formatted only' }] };
      });
      const host = fixture.componentInstance;
      const id = host[kind].id;
      expect(host.form.controls[id].value).toBe(kind === 'dropdown' ? 'a' : 'b');
      expect(host[kind].list_items).toEqual(options());
      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Formatted only');
      choose(fixture, kind, 'c');
      expect(host.form.controls[id].value).toBe('c');
      expect(serialise(host)[id]).toEqual({ value: options()[2], list_items: options() });
      expect(host.form.controls.safe.value).toBe('Cadw’r testun');
    });

    it(`restores the ${kind} formatted code when the raw selection is empty`, async () => {
      const fixture = await mount(host => {
        host[kind].value = '';
        host[kind].formatted_value = { value: { code: 'c', label: 'Cymru' }, list_items: options() };
      });
      const host = fixture.componentInstance;
      expect(host.form.controls[host[kind].id].value).toBe('c');
      if (kind === 'dropdown') {
        expect((fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('#primary_choice')!.selectedOptions[0].textContent).toBe('Cymru');
      } else {
        expect((fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#primary_direction_c')!.checked).toBe(true);
      }
      expect(serialise(host)[host[kind].id]).toEqual({ value: options()[2], list_items: options() });
    });

    it(`renders formatted ${kind} choices when only formatted options and a saved selection are supplied`, async () => {
      const fixture = await mount(host => {
        host[kind] = field(kind === 'dropdown' ? 'DynamicList' : 'DynamicRadioList', host[kind].id, null, []);
        host[kind].formatted_value = { value: { code: 'b', label: 'Beta' }, list_items: options() };
      });
      const host = fixture.componentInstance;
      const element = fixture.nativeElement as HTMLElement;
      expect(host.form.controls[host[kind].id].value).toBe('b');
      if (kind === 'dropdown') {
        expect(Array.from(element.querySelector<HTMLSelectElement>('#primary_choice')!.options, option => option.textContent)).toEqual(['--Select a value--', 'Alpha', 'Beta', 'Cymru']);
      } else {
        expect(element.querySelectorAll('[id^="primary_direction_"]')).toHaveLength(3);
        expect(element.querySelector<HTMLInputElement>('#primary_direction_b')!.checked).toBe(true);
      }
      choose(fixture, kind, 'c');
      expect(serialise(host)[host[kind].id]).toEqual({ value: options()[2], list_items: options() });
    });

    it(`preserves the ${kind} explicit empty wrapped option list and its saved code without replacing the raw policy`, async () => {
      const emptyOptions: ReturnType<typeof options> = [];
      const wrapped = { value: { code: 'b', label: 'Beta' }, list_items: emptyOptions };
      const fixture = await mount(host => {
        host[kind] = field(kind === 'dropdown' ? 'DynamicList' : 'DynamicRadioList', host[kind].id, wrapped, []);
        host[kind].formatted_value = { value: { code: 'c', label: 'Cymru' }, list_items: options() };
      });
      const host = fixture.componentInstance;
      const element = fixture.nativeElement as HTMLElement;
      expect(host.form.controls[host[kind].id].value).toBe('b');
      expect(host[kind].list_items).toEqual([]);
      expect(wrapped).toEqual({ value: { code: 'b', label: 'Beta' }, list_items: [] });
      expect(serialise(host)[host[kind].id]).toBe('b');
      if (kind === 'dropdown') {
        expect(Array.from(element.querySelector<HTMLSelectElement>('#primary_choice')!.options, option => option.textContent)).toEqual(['--Select a value--']);
        expect(element.querySelector<HTMLSelectElement>('#primary_choice')!.selectedOptions).toHaveLength(0);
      } else {
        expect(element.querySelectorAll('[id^="primary_direction_"]')).toHaveLength(0);
      }
      expect(host.other.getRawValue()).toEqual({ safe: 'Other form', choice: 'c', direction: 'c' });
      expect(host.form.controls.safe.value).toBe('Cadw’r testun');
    });

    it(`preserves an unmatched ${kind} code until the user explicitly chooses a current option`, async () => {
      const fixture = await mount(host => { host[kind].value = 'retired-but-valid'; });
      const host = fixture.componentInstance;
      const otherBefore = host.other.getRawValue();
      expect(host.form.controls[host[kind].id].value).toBe('retired-but-valid');
      expect(serialise(host)[host[kind].id]).toBe('retired-but-valid');
      choose(fixture, kind, 'a');
      expect(serialise(host)[host[kind].id]).toEqual({ value: options()[0], list_items: options() });
      expect(host.other.getRawValue()).toEqual(otherBefore);
      expect(host.form.controls.safe.value).toBe('Cadw’r testun');
    });
  }

  it('retains the distinct empty dropdown and radio contracts without selecting an option or clearing siblings', async () => {
    const fixture = await mount(host => { host.dropdown.value = ''; host.radio.value = ''; });
    const host = fixture.componentInstance;
    expect(host.form.controls.choice.value).toBeNull();
    expect(host.form.controls.direction.value).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('#primary_choice')!.selectedIndex).toBe(0);
    expect(Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('[id^="primary_direction_"]')).every(input => !input.checked)).toBe(true);
    expect(host.other.getRawValue()).toEqual({ safe: 'Other form', choice: 'c', direction: 'c' });
    expect(host.form.controls.safe.value).toBe('Cadw’r testun');
  });

  it('restores a wrapped multiselect then deselects and reselects through real checkboxes and the serializer', async () => {
    const fixture = await mount(host => { host.multi.value = { value: [options()[2], options()[0]], list_items: options() }; });
    const host = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    const writer: WriteDynamicMultiSelectListFieldComponent =
      fixture.debugElement.query(By.directive(WriteDynamicMultiSelectListFieldComponent)).componentInstance;
    const checkboxes = Array.from(element.querySelectorAll<HTMLInputElement>('ccd-write-dynamic-multi-select-list-field input[type="checkbox"]'));

    expect(writer.checkboxes).toBeInstanceOf(FormArray);
    expect(writer.checkboxes.getRawValue()).toEqual([options()[2], options()[0]]);
    expect(host.form.controls.choices).toBe(writer.dynamicListFormControl);
    expect(checkboxes.map(checkbox => checkbox.value)).toEqual(['a', 'b', 'c']);
    expect(checkboxes.map(checkbox => checkbox.id)).toEqual(['primary_choices_a', 'primary_choices_b', 'primary_choices_c']);
    expect(checkboxes.filter(checkbox => checkbox.checked).map(checkbox => checkbox.value)).toEqual(['a', 'c']);
    const beforeOther = host.other.getRawValue();
    element.querySelector<HTMLInputElement>('#primary_choices_a')!.click();
    fixture.detectChanges();
    expect(host.form.controls.choices.value).toEqual([options()[2]]);
    element.querySelector<HTMLInputElement>('#primary_choices_b')!.click();
    fixture.detectChanges();
    expect(host.form.controls.choices.value).toEqual([options()[2], options()[1]]);
    const payload = serialise(host);
    expect(payload.choices).toEqual({ value: [options()[1], options()[2]], list_items: options() });
    expect(payload.safe).toBe('Cadw’r testun');
    expect(host.form.controls.choices.value).toEqual([options()[2], options()[1]]);
    expect(host.other.getRawValue()).toEqual(beforeOther);
    expect(host.form.controls.safe.value).toBe('Cadw’r testun');
    expect(element.querySelector('ccd-markdown')?.textContent).toContain('Alpha');
  });

  it('uses formatted multiselect options and values only when the raw options and selection are absent', async () => {
    const fixture = await mount(host => {
      host.multi = field('DynamicMultiSelectList', 'choices', null, []);
      host.multi.formatted_value = { value: [options()[1]], list_items: options() };
    });
    const host = fixture.componentInstance;
    expect(host.multi.list_items).toEqual(options());
    expect(host.form.controls.choices.value).toEqual([options()[1]]);
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#primary_choices_b')!.checked).toBe(true);
    expect(serialise(host).choices).toEqual({ value: [options()[1]], list_items: options() });
  });

  it('keeps a populated raw multiselect ahead of formatted alternatives and can deselect every choice', async () => {
    const fixture = await mount(host => {
      host.multi.formatted_value = { value: [options()[2]], list_items: [{ code: 'formatted', label: 'Formatted only' }] };
    });
    const host = fixture.componentInstance;
    expect(host.form.controls.choices.value).toEqual([options()[1]]);
    expect(host.multi.list_items).toEqual(options());
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#primary_choices_b')!.click();
    fixture.detectChanges();
    expect(host.form.controls.choices.value).toEqual([]);
    expect(serialise(host).choices).toEqual({ value: [], list_items: options() });
    expect(host.form.controls.choice.value).toBe('a');
    expect(host.form.controls.direction.value).toBe('b');
  });

  it.each([
    ['null', null],
    ['non-array object', options()[0]]
  ])('normalizes a %s multiselect value to no selection and supports choosing an option', async (_label, initialValue) => {
    const fixture = await mount(host => { host.multi.value = initialValue; });
    const host = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    const checkboxes = Array.from(element.querySelectorAll<HTMLInputElement>('[id^="primary_choices_"]'));

    expect(checkboxes).toHaveLength(options().length);
    expect(checkboxes.every(checkbox => !checkbox.checked)).toBe(true);
    expect(host.form.controls.choices.value).toEqual([]);

    element.querySelector<HTMLInputElement>('#primary_choices_a')!.click();
    fixture.detectChanges();
    expect(host.form.controls.choices.value).toEqual([options()[0]]);
  });

  it('keeps parent-present radio option IDs distinct and activates each option through its label', async () => {
    const fixture = await mount(host => {
      host.radioParent = new FormGroup({ id: new FormControl('1'), value: new FormControl('value') });
    });

    const radioGroup = (fixture.nativeElement as HTMLElement).querySelector('ccd-write-dynamic-radio-list-field')!;
    const radios = Array.from(radioGroup.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    const labels = Array.from(radioGroup.querySelectorAll<HTMLLabelElement>('label[for]'));
    expect(radios.map(radio => radio.id)).toEqual(['1a', '1b', '1c']);
    expect(new Set(radios.map(radio => radio.id)).size).toBe(radios.length);
    expect(labels.map(label => label.htmlFor)).toEqual(radios.map(radio => radio.id));

    for (const [index, code] of ['a', 'b', 'c'].entries()) {
      labels[index].click();
      fixture.detectChanges();
      expect(radios[index].checked).toBe(true);
      expect(fixture.componentInstance.radioParent!.controls.direction.value).toBe(code);
    }
  });

  it('keeps same-key controls in separate host groups independent during dropdown and radio changes', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    const primaryChoice = host.form.controls.choice;
    const otherChoice = host.other.controls.choice;
    const primaryDirection = host.form.controls.direction;
    const otherDirection = host.other.controls.direction;
    choose(fixture, 'dropdown', 'b');
    choose(fixture, 'radio', 'a');
    expect(host.form.controls.choice).toBe(primaryChoice);
    expect(host.form.controls.direction).toBe(primaryDirection);
    expect(host.other.controls.choice).toBe(otherChoice);
    expect(host.other.controls.direction).toBe(otherDirection);
    expect(host.other.getRawValue()).toEqual({ safe: 'Other form', choice: 'c', direction: 'c' });
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#other_direction_c')!.checked).toBe(true);
    const ids = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[id]'), element => element.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
