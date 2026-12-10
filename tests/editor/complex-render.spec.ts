import { describe, expect, it, vi } from 'vitest';
import { CcdCaseTitlePipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/case-title/ccd-case-title.pipe';
import { CommonModule } from '@angular/common';
import { Component, Input, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { PaletteContext } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { BehaviorSubject } from 'rxjs';
import { RpxTranslatePipe, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { ReadComplexFieldRawComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/complex/read-complex-field-raw.component';
import { ReadComplexFieldTableComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/complex/read-complex-field-table.component';
import { LabelSubstitutorDirective } from '../../projects/core-lib/case/editor-source/lib/shared/directives/substitutor/label-substitutor.directive';
import { PlaceholderService } from '../../projects/core-lib/case/editor-source/lib/shared/directives/substitutor/services/placeholder.service';
import { FieldsUtils } from '../../projects/core-lib/case/editor-source/lib/shared/services/fields/fields.utils';
import { ReadFieldsFilterPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/complex/ccd-read-fields-filter.pipe';
import { CaseField } from '../../projects/core-lib/case/editor-source/lib/shared/domain/definition/case-field.model';

export const registered = true;
@Component({ selector: 'ccd-field-read', template: '', standalone: false })
class FieldStub { @Input() caseField: unknown; @Input() context: unknown; @Input() caseFields: unknown; @Input() topLevelFormGroup: unknown; @Input() idPrefix: unknown; }
@Pipe({ name: 'ccdIsCompound', standalone: false }) class CompoundStub implements PipeTransform {
  transform(field: CaseField) { return ['Complex', 'Collection'].includes(field.field_type?.type); }
}
@Pipe({ name: 'rpxTranslate', standalone: false }) class TranslationStub implements PipeTransform { transform(value: string) { return value; } }

function configureComplexFieldTest() {
  const language$ = new BehaviorSubject('en');
  return TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [ReadComplexFieldRawComponent, ReadComplexFieldTableComponent, LabelSubstitutorDirective,
      FieldStub, ReadFieldsFilterPipe, CompoundStub, TranslationStub],
    providers: [FieldsUtils, PlaceholderService,
      { provide: RpxTranslatePipe, useValue: { transform: (value: string) => value } },
      { provide: RpxTranslationService, useValue: { language$, language: 'en' } }]
  }).compileComponents();
}

describe('Complex field form binding', () => {
  for (const [label, component] of [['raw', ReadComplexFieldRawComponent], ['table', ReadComplexFieldTableComponent]] as const) {
    it(`substitutes form values in the ${label} template`, async () => {
      await configureComplexFieldTest();
      const fixture = TestBed.createComponent(component);
      const field = Object.assign(new CaseField(), { id: 'child', label: 'Hello ${name}', field_type: { id: 'Text', type: 'Text' }, value: 'value' });
      fixture.componentInstance.caseField = Object.assign(new CaseField(), { id: 'parent', label: 'Parent', field_type: { id: 'Complex', type: 'Complex', complex_fields: [field] }, value: { child: 'value' } });
      const root = new FormGroup({ data: new FormGroup({ name: new FormControl('Alex') }) });
      fixture.componentInstance.topLevelFormGroup = root.controls.data;
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Hello Alex');
    });
  }

  it('renders ordered raw field labels and values and omits empty fields', async () => {
    await configureComplexFieldTest();
    const fixture = TestBed.createComponent(ReadComplexFieldRawComponent);
    const child = (id: string, label: string, value: string | null) => Object.assign(new CaseField(), {
      id, label, value, field_type: { id: 'Text', type: 'Text' }
    });
    const root = new FormGroup({ data: new FormGroup({}) });
    fixture.componentRef.setInput('topLevelFormGroup', root.controls.data);
    fixture.componentRef.setInput('context', PaletteContext.CHECK_YOUR_ANSWER);
    fixture.componentRef.setInput('caseField', Object.assign(new CaseField(), {
      id: 'parent',
      label: 'Parent',
      value: { last: 'Example' },
      field_type: { id: 'Complex', type: 'Complex', complex_fields: [
        child('first', 'First name', 'Ada'), child('empty', 'Empty', ''), child('last', 'Last name', null)
      ] }
    }));
    fixture.detectChanges();

    const list = (fixture.nativeElement as HTMLElement).querySelector('dl');
    expect(list).not.toBeNull();
    expect(Array.from(list!.querySelectorAll('dt'), label => label.textContent?.trim())).toEqual(['First name', 'Last name']);
    expect(list!.querySelectorAll('dd')).toHaveLength(2);
    expect(fixture.debugElement.queryAll(By.directive(FieldStub)).map(element => {
      const rendered = element.componentInstance as FieldStub;
      const field = rendered.caseField as CaseField;
      return [field.id, field.value, rendered.context];
    })).toEqual([
      ['first', 'Ada', PaletteContext.CHECK_YOUR_ANSWER],
      ['last', 'Example', PaletteContext.CHECK_YOUR_ANSWER]
    ]);
  });

  it('renders populated table rows in source order, omits empty rows, and passes context to child fields', async () => {
    await configureComplexFieldTest();
    const fixture = TestBed.createComponent(ReadComplexFieldTableComponent);
    const child = (id: string, label: string, value: string | null) => Object.assign(new CaseField(), {
      id, label, value, field_type: { id: 'Text', type: 'Text' }
    });
    const parent = Object.assign(new CaseField(), {
      id: 'parent', label: 'Person', value: { first: 'Ada', last: 'Lovelace', empty: '' },
      field_type: { id: 'Complex', type: 'Complex', complex_fields: [
        child('first', 'First name', 'Ada'), child('last', 'Last name', 'Lovelace'), child('empty', 'Empty', '')
      ] }
    });
    fixture.componentRef.setInput('caseField', parent);
    fixture.componentRef.setInput('caseFields', [parent]);
    fixture.componentRef.setInput('context', PaletteContext.CHECK_YOUR_ANSWER);
    const root = new FormGroup({ data: new FormGroup({}) });
    fixture.componentRef.setInput('topLevelFormGroup', root.controls.data);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(Array.from(element.querySelectorAll('tr.complex-panel-simple-field th'), header => header.textContent?.trim()))
      .toEqual(['First name', 'Last name']);
    expect(fixture.debugElement.queryAll(By.directive(FieldStub)).map(debugElement => {
      const rendered = debugElement.componentInstance as FieldStub;
      return [(rendered.caseField as CaseField).id, (rendered.caseField as CaseField).value, rendered.context];
    })).toEqual([
      ['first', 'Ada', PaletteContext.CHECK_YOUR_ANSWER],
      ['last', 'Lovelace', PaletteContext.CHECK_YOUR_ANSWER]
    ]);

    const hydratedParent = Object.assign(new CaseField(), {
      id: 'parent', label: 'Person', value: { first: 'Ada', last: 'Lovelace', empty: '' },
      field_type: { id: 'Complex', type: 'Complex', complex_fields: [
        child('first', 'First name', null), child('last', 'Last name', null), child('empty', 'Empty', null)
      ] }
    });
    fixture.componentRef.setInput('caseField', hydratedParent);
    fixture.componentRef.setInput('caseFields', [hydratedParent]);
    fixture.detectChanges();

    expect(Array.from(element.querySelectorAll('tr.complex-panel-simple-field th'), header => header.textContent?.trim()))
      .toEqual(['First name', 'Last name']);
    expect(fixture.debugElement.queryAll(By.directive(FieldStub)).map(debugElement => {
      const rendered = debugElement.componentInstance as FieldStub;
      return [(rendered.caseField as CaseField).id, (rendered.caseField as CaseField).value, rendered.context];
    })).toEqual([
      ['first', 'Ada', PaletteContext.CHECK_YOUR_ANSWER],
      ['last', 'Lovelace', PaletteContext.CHECK_YOUR_ANSWER]
    ]);
  });

  it('renders populated compound children in a single table row', async () => {
    await configureComplexFieldTest();
    const fixture = TestBed.createComponent(ReadComplexFieldTableComponent);
    const leaf = Object.assign(new CaseField(), {
      id: 'street', label: 'Street', value: 'High Street', field_type: { id: 'Text', type: 'Text' }
    });
    const address = Object.assign(new CaseField(), {
      id: 'address', label: 'Address', value: { street: 'High Street' },
      field_type: { id: 'Address', type: 'Complex', complex_fields: [leaf] }
    });
    const parent = Object.assign(new CaseField(), {
      id: 'parent', label: 'Person', value: { address: address.value },
      field_type: { id: 'Complex', type: 'Complex', complex_fields: [address] }
    });
    fixture.componentRef.setInput('caseField', parent);
    fixture.componentRef.setInput('context', PaletteContext.CHECK_YOUR_ANSWER);
    const root = new FormGroup({ data: new FormGroup({}) });
    fixture.componentRef.setInput('topLevelFormGroup', root.controls.data);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tr.complex-panel-compound-field')).toHaveLength(1);
    const rendered = fixture.debugElement.query(By.directive(FieldStub)).componentInstance as FieldStub;
    expect((rendered.caseField as CaseField).id).toBe('address');
    expect(rendered.context).toBe(PaletteContext.CHECK_YOUR_ANSWER);
  });

  it('keeps the complex title when the table has no child rows and builds its dummy path from the id prefix', async () => {
    await configureComplexFieldTest();
    const fixture = TestBed.createComponent(ReadComplexFieldTableComponent);
    fixture.componentRef.setInput('caseField', Object.assign(new CaseField(), {
      id: 'parent', label: 'Person', value: {}, field_type: { id: 'Complex', type: 'Complex', complex_fields: [] }
    }));
    fixture.componentRef.setInput('idPrefix', 'claim_0');
    const root = new FormGroup({ data: new FormGroup({}) });
    fixture.componentRef.setInput('topLevelFormGroup', root.controls.data);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.complex-panel-title')?.textContent).toContain('Person');
    expect(element.querySelectorAll('tbody tr')).toHaveLength(0);
    expect(fixture.componentInstance.path).toBe('parent_claim_0value');
  });

  it('keeps the original raw label intact when expansion exceeds the text limit', async () => {
    await configureComplexFieldTest();

    const fixture = TestBed.createComponent(ReadComplexFieldRawComponent);
    const label = 'Hello ${name} ${detail}';
    const form = new FormGroup({ name: new FormControl('Alex'), detail: new FormControl('x'.repeat(4_000_001)) });
    const root = new FormGroup({ data: form });
    const child = Object.assign(new CaseField(), {
      id: 'child', label, field_type: { id: 'Text', type: 'Text' }, value: 'value',
    });
    fixture.componentInstance.caseField = Object.assign(new CaseField(), {
      id: 'parent',
      label: 'Parent',
      field_type: { id: 'Complex', type: 'Complex', complex_fields: [child] },
      value: { child: 'value' },
    });
    fixture.componentInstance.topLevelFormGroup = root.controls.data;
    fixture.detectChanges();

    const renderedLabel = () => fixture.nativeElement.querySelector('dt .text-16')?.textContent.trim();
    expect(renderedLabel()).toBe(label);
    fixture.destroy();
  });
});

describe('Placeholder migration contract', () => {
  it('treats case-data dollar replacement symbols as literal text', () => {
    const value = "$' | $` | $$";
    expect(new PlaceholderService().resolvePlaceholders({ value }, 'before ${value} after'))
      .toBe(`before ${value} after`);
  });

  it('substitutes repeated values while leaving self-references empty', () => {
    const service = new PlaceholderService();
    expect(service.resolvePlaceholders({ name: 'Alex', age: 34, loop: '${loop}' }, '${name} ${age} ${name} ${loop}')).toBe('Alex 34 Alex ');
  });
  it('resets the work budget between successful calls on the same substitutor', () => {
    const value = 'x'.repeat(260000);
    const substitutor = new PlaceholderService.PlaceholderSubstitutor({ pageFormFields: { label: value }, stringToResolve: '${label}' });
    const mismatchedCalls: number[] = [];

    for (let call = 1; call <= 260; call++) {
      if (substitutor.resolvePlaceholders() !== value) {
        mismatchedCalls.push(call);
      }
    }

    expect(mismatchedCalls).toEqual([]);
  });
  it('preserves a finite depth-twelve expansion', () => {
    const fields = Object.fromEntries(Array.from({ length: 13 }, (_, index) => [
      `f${index}`,
      index === 12 ? 'X' : `\${f${index + 1}}\${f${index + 1}}`,
    ]));

    expect(new PlaceholderService().resolvePlaceholders(fields, '${f0}')).toBe('X'.repeat(4096));
  });
  it('bounds repeated wide-form clones and resets that budget for a later invocation', () => {
    const person = { name: '${person.fullName}', fullName: '${person.name}' };
    const fields = { ...Object.fromEntries(Array.from({ length: 5000 }, (_, index) => [`unused${index}`, 'X'])), person };
    const substitutor = new PlaceholderService.PlaceholderSubstitutor({ pageFormFields: fields, stringToResolve: '${person.name}' });
    const clone = vi.spyOn(FieldsUtils, 'cloneObject');

    try {
      expect(substitutor.resolvePlaceholders()).toBe('${person.name}');
      const cloneCallsAfterFallback = clone.mock.calls.length;
      expect(cloneCallsAfterFallback).toBeLessThan(200);

      person.name = 'Alex';
      expect(substitutor.resolvePlaceholders()).toBe('Alex');
      expect(clone).toHaveBeenCalledTimes(cloneCallsAfterFallback + 1);
    } finally {
      clone.mockRestore();
    }
  });
  it('allows one finite dotted lookup on a wide form', () => {
    const fields = {
      ...Object.fromEntries(Array.from({ length: 5000 }, (_, index) => [`unused${index}`, 'X'])),
      person: { name: 'Alex' },
    };
    const clone = vi.spyOn(FieldsUtils, 'cloneObject');

    try {
      expect(new PlaceholderService().resolvePlaceholders(fields, 'Hello ${person.name}')).toBe('Hello Alex');
      expect(clone).toHaveBeenCalledTimes(1);
    } finally {
      clone.mockRestore();
    }
  });
  it('resolves many dotted placeholders on a wide form with one bounded root clone', () => {
    const fields = {
      ...Object.fromEntries(Array.from({ length: 5000 }, (_, index) => [`unused${index}`, 'X'])),
      person: { name: 'Alex' }
    };
    const template = Array.from({ length: 120 }, () => '${person.name}').join(' ');
    const clone = vi.spyOn(FieldsUtils, 'cloneObject');

    try {
      expect(new PlaceholderService().resolvePlaceholders(fields, template))
        .toBe(Array.from({ length: 120 }, () => 'Alex').join(' '));
      expect(clone).toHaveBeenCalledTimes(1);
    } finally {
      clone.mockRestore();
    }
  });
  it('preserves null input and treats missing fields as empty', () => {
    const service = new PlaceholderService();
    expect(service.resolvePlaceholders({}, null)).toBeNull();
    expect(service.resolvePlaceholders({}, 'Before ${missing} after')).toBe('Before  after');
  });
});

describe('Case title migration contract', () => {
  it('resolves disabled form values and falls back to case fields', () => {
    const fields = [{ id: 'name', value: 'stored', field_type: { type: 'Text' } }, { id: 'caseType', value: 'Appeal', field_type: { type: 'Text' } }] as unknown as Parameters<CcdCaseTitlePipe['transform']>[1];
    const form = new FormGroup({ name: new FormControl({ value: 'Alex', disabled: true }) });
    const pipe = new CcdCaseTitlePipe(new PlaceholderService(), new FieldsUtils());
    expect(pipe.transform('${name} - ${caseType}', fields, form)).toBe('Alex - Appeal');
  });
});
