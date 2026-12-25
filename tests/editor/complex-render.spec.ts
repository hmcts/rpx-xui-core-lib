import { describe, expect, it, vi } from 'vitest';
import { CcdCaseTitlePipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/case-title/ccd-case-title.pipe';
import { CommonModule } from '@angular/common';
import { Component, Input, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { PaletteContext, ReadComplexFieldTableComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { BehaviorSubject } from 'rxjs';
import { RpxTranslatePipe, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { ReadComplexFieldRawComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/complex/read-complex-field-raw.component';
import { LabelSubstitutorDirective } from '../../projects/core-lib/case/editor-source/lib/shared/directives/substitutor/label-substitutor.directive';
import { PlaceholderService } from '../../projects/core-lib/case/editor-source/lib/shared/directives/substitutor/services/placeholder.service';
import { FieldsUtils } from '../../projects/core-lib/case/editor-source/lib/shared/services/fields/fields.utils';
import { ReadFieldsFilterPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/complex/ccd-read-fields-filter.pipe';
import { CaseField } from '../../projects/core-lib/case/editor-source/lib/shared/domain/definition/case-field.model';
import { IsCompoundPipe } from '../../projects/core-lib/case/read-fields/lib/shared/components/palette/utils/is-compound.pipe';

export const registered = true;
@Component({ selector: 'ccd-field-read', template: '', standalone: false })
class FieldStub { @Input() caseField: unknown; @Input() context: unknown; @Input() caseFields: unknown; @Input() topLevelFormGroup: unknown; @Input() idPrefix: unknown; }
@Pipe({ name: 'rpxTranslate', standalone: false }) class TranslationStub implements PipeTransform { transform(value: string) { return value; } }

function configureComplexFieldTest() {
  const language$ = new BehaviorSubject('en');
  return TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [ReadComplexFieldRawComponent, ReadComplexFieldTableComponent, LabelSubstitutorDirective,
      FieldStub, ReadFieldsFilterPipe, IsCompoundPipe, TranslationStub],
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

    const embeddedChildren = [
      { id: 'AddressLine1', label: 'Line 1', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' }, value: 'Flat 9' },
      { id: 'AddressLine2', label: 'Line 2', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' }, value: '' },
      { id: 'AddressLine3', label: 'Line 3', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' }, value: 'Poplar' }
    ] as CaseField[];
    const embeddedFixture = TestBed.createComponent(ReadComplexFieldRawComponent);
    embeddedFixture.componentRef.setInput('caseField', {
      id: '', label: 'Complex Field', display_context: 'OPTIONAL',
      field_type: { id: 'IAmVeryComplex', type: 'Complex', complex_fields: embeddedChildren }
    } as CaseField);
    embeddedFixture.componentRef.setInput('context', PaletteContext.CHECK_YOUR_ANSWER);
    embeddedFixture.componentRef.setInput('topLevelFormGroup', root.controls.data);
    embeddedFixture.detectChanges();
    const embeddedReaders = embeddedFixture.debugElement.queryAll(By.directive(FieldStub));
    expect(embeddedReaders).toHaveLength(2);
    expect(embeddedReaders.map(element => (element.componentInstance as FieldStub).caseField))
      .toMatchObject([embeddedChildren[0], embeddedChildren[2]]);
    expect(embeddedReaders.map(element => (element.componentInstance as FieldStub).context))
      .toEqual([PaletteContext.CHECK_YOUR_ANSWER, PaletteContext.CHECK_YOUR_ANSWER]);

    const parentChildren = embeddedChildren.map(({ id, label, display_context, field_type }) => ({
      id, label, display_context, field_type
    })) as CaseField[];
    const parentValues = { AddressLine1: 'Flat 9', AddressLine2: '111 East India road', AddressLine3: 'Poplar' };
    const parentFixture = TestBed.createComponent(ReadComplexFieldRawComponent);
    parentFixture.componentRef.setInput('caseField', {
      id: '', label: 'Complex Field', display_context: 'OPTIONAL',
      field_type: { id: 'IAmVeryComplex', type: 'Complex', complex_fields: parentChildren }, value: parentValues
    } as CaseField);
    parentFixture.componentRef.setInput('context', PaletteContext.CHECK_YOUR_ANSWER);
    parentFixture.componentRef.setInput('topLevelFormGroup', root.controls.data);
    parentFixture.detectChanges();
    const parentReaders = parentFixture.debugElement.queryAll(By.directive(FieldStub));
    expect(parentReaders).toHaveLength(3);
    expect(parentReaders.map(element => (element.componentInstance as FieldStub).caseField))
      .toMatchObject(parentChildren.map(child => ({ ...child, value: parentValues[child.id as keyof typeof parentValues] })));
    expect(parentReaders.map(element => (element.componentInstance as FieldStub).context))
      .toEqual(Array(3).fill(PaletteContext.CHECK_YOUR_ANSWER));
  });

  it('renders populated parent-owned raw children and omits a child with no parent value', async () => {
    await configureComplexFieldTest();
    const fixture = TestBed.createComponent(ReadComplexFieldRawComponent);
    const child = (id: string, label: string) => Object.assign(new CaseField(), {
      id, label, value: null, field_type: { id: 'Text', type: 'Text' }
    });
    const parent = Object.assign(new CaseField(), {
      id: 'parent', label: 'Complex Field',
      value: { AddressLine1: 'Flat 9', AddressLine3: 'Poplar' },
      field_type: { id: 'Complex', type: 'Complex', complex_fields: [
        child('AddressLine1', 'Line 1'), child('AddressLine2', 'Line 2'), child('AddressLine3', 'Line 3')
      ] }
    });
    fixture.componentRef.setInput('caseField', parent);
    fixture.componentRef.setInput('topLevelFormGroup', new FormGroup({ data: new FormGroup({}) }).controls.data);
    fixture.detectChanges();

    const list = (fixture.nativeElement as HTMLElement).querySelector('dl');
    expect(list).not.toBeNull();
    expect(Array.from(list!.querySelectorAll('dt'), label => label.textContent?.trim())).toEqual(['Line 1', 'Line 3']);
    expect(fixture.debugElement.queryAll(By.directive(FieldStub)).map(element => {
      return ((element.componentInstance as FieldStub).caseField as CaseField).value;
    })).toEqual(['Flat 9', 'Poplar']);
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

  it('interpolates dotted child labels from the top-level form in the complex table', async () => {
    await configureComplexFieldTest();
    const scenarios = [
      { documentType: 'order', header: 'Is this order ready to be sealed and issued' },
      { documentType: 'direction', header: 'Is this direction ready to be sealed and issued' }
    ];
    for (const { documentType, header } of scenarios) {
      const field = Object.assign(new CaseField(), {
        id: 'judgeApproval1', label: 'Judge approval', display_context: 'OPTIONAL',
        value: { inlineDocType: 'order', isReady: 'Yes' },
        field_type: { id: 'JudgeApproval', type: 'Complex', complex_fields: [
          Object.assign(new CaseField(), {
            id: 'inlineDocType', label: 'Document type', display_context: 'OPTIONAL',
            field_type: { id: 'Text', type: 'Text' }
          }),
          Object.assign(new CaseField(), {
            id: 'isReady', label: 'Is this ${judgeApproval1.inlineDocType} ready to be sealed and issued',
            display_context: 'OPTIONAL', field_type: { id: 'YesOrNo', type: 'YesOrNo' }
          })
        ] }
      });
      const root = new FormGroup({ data: new FormGroup({ judgeApproval1: new FormGroup({
        inlineDocType: new FormControl(documentType), isReady: new FormControl('Yes')
      }) }) });
      const fixture = TestBed.createComponent(ReadComplexFieldTableComponent);
      try {
        fixture.componentRef.setInput('caseField', field);
        fixture.componentRef.setInput('caseFields', [field]);
        fixture.componentRef.setInput('context', PaletteContext.CHECK_YOUR_ANSWER);
        fixture.componentRef.setInput('topLevelFormGroup', root.controls.data);
        fixture.detectChanges();

        const table = fixture.nativeElement as HTMLElement;
        const headers = table.querySelectorAll('tr.complex-panel-simple-field th[scope="row"]');
        expect(Array.from(headers, cell => cell.textContent?.trim())).toEqual(['Document type', header]);
      } finally {
        fixture.destroy();
      }
    }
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

  it('renders the configured legal adviser label with a nested StaffUser value', async () => {
    await configureComplexFieldTest();
    const fixture = TestBed.createComponent(ReadComplexFieldTableComponent);
    const selectedUser = { idamId: 'test-staff-user-id' };
    const legalAdviser = Object.assign(new CaseField(), {
      id: 'legalAdviser', label: 'Enter name of a legal adviser', value: null,
      display_context: 'OPTIONAL', display_context_parameter: '#ARGUMENT(CATEGORY-LEGAL-OPS)',
      field_type: { id: 'StaffUser', type: 'Complex', complex_fields: [
        Object.assign(new CaseField(), {
          id: 'idamId', label: 'Enter name of a legal adviser', value: null,
          display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' }
        })
      ] }
    });
    const parent = Object.assign(new CaseField(), {
      id: 'sendMessageObject', label: '', value: { legalAdviser: selectedUser },
      field_type: { id: 'Message', type: 'Complex', complex_fields: [legalAdviser] }
    });
    const root = new FormGroup({ data: new FormGroup({}) });
    fixture.componentRef.setInput('caseField', parent);
    fixture.componentRef.setInput('topLevelFormGroup', root.controls.data);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(Array.from(element.querySelectorAll('tr.complex-panel-simple-field th'), header => header.textContent?.trim()))
      .toEqual(['Enter name of a legal adviser']);
    expect(element.querySelectorAll('tr.complex-panel-compound-field')).toHaveLength(0);
    const renderedFields = fixture.debugElement.queryAll(By.directive(FieldStub));
    expect(renderedFields).toHaveLength(1);
    const rendered = renderedFields[0].componentInstance as FieldStub;
    expect((rendered.caseField as CaseField).value).toEqual(selectedUser);
    expect((rendered.caseField as CaseField).field_type.complex_fields?.map(field => field.id)).toEqual(['idamId']);
  });

  it('shows complex date children using their parent scoped show conditions', async () => {
    await configureComplexFieldTest();
    const fixture = TestBed.createComponent(ReadComplexFieldTableComponent);
    const child = (id: string, type: string, value: unknown, showCondition?: string) => Object.assign(new CaseField(), {
      id, value, show_condition: showCondition, display_context: 'MANDATORY', field_type: { id: type, type }
    });
    const createParent = (values: { unavailableDateType: string; date: string | null; fromDate: string | null; toDate: string | null }) => Object.assign(new CaseField(), {
      id: 'unavailableDatesForMediation', label: 'Unavailable dates 1', value: values,
      field_type: { id: 'MediationUnavailableDate', type: 'Complex', complex_fields: [
        child('unavailableDateType', 'FixedRadioList', values.unavailableDateType),
        child('date', 'Date', values.date, 'parent.unavailableDatesForMediation.unavailableDateType="SINGLE_DATE"'),
        child('fromDate', 'Date', values.fromDate, 'parent.unavailableDatesForMediation.unavailableDateType="DATE_RANGE"'),
        child('toDate', 'Date', values.toDate, 'parent.unavailableDatesForMediation.unavailableDateType="DATE_RANGE"')
      ] }
    });
    const rangeValues: { unavailableDateType: string; date: string | null; fromDate: string | null; toDate: string | null } = {
      unavailableDateType: 'DATE_RANGE', date: null, fromDate: '2025-01-02', toDate: '2025-01-03'
    };
    const parent = createParent(rangeValues);
    const root = new FormGroup({ data: new FormGroup({ unavailableDatesForMediation: new FormGroup({
      unavailableDateType: new FormControl(rangeValues.unavailableDateType), date: new FormControl(rangeValues.date),
      fromDate: new FormControl(rangeValues.fromDate), toDate: new FormControl(rangeValues.toDate)
    }) }) });
    fixture.componentRef.setInput('caseField', parent);
    fixture.componentRef.setInput('topLevelFormGroup', root.controls.data);
    fixture.detectChanges();

    const renderedFieldIds = () => fixture.debugElement.queryAll(By.directive(FieldStub)).map(debugElement =>
      ((debugElement.componentInstance as FieldStub).caseField as CaseField).id);
    expect(renderedFieldIds()).toEqual(['unavailableDateType', 'fromDate', 'toDate']);

    const singleDateValues: { unavailableDateType: string; date: string | null; fromDate: string | null; toDate: string | null } = {
      unavailableDateType: 'SINGLE_DATE', date: '2025-01-04', fromDate: null, toDate: null
    };
    fixture.componentRef.setInput('caseField', createParent(singleDateValues));
    (root.controls.data.get('unavailableDatesForMediation') as FormGroup).setValue(singleDateValues);
    fixture.detectChanges();
    expect(renderedFieldIds()).toEqual(['unavailableDateType', 'date']);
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
  it('substitutes matched null, empty, unmatched and object fields as empty values', () => {
    const fields: Record<string, unknown> = { Age: null, Markdownlabel: null, Empty: '', PersonAddress: {}, D8Document: 'photo.jpg' };
    const template = 'First Name is ${Age} years old ${Age} and markdown is ${Markdownlabel} and address is ${Address} and document ${D8Document} and empty ${Empty}';

    expect(new PlaceholderService().resolvePlaceholders(fields, template))
      .toBe('First Name is  years old  and markdown is  and address is  and document photo.jpg and empty ');
  });
  it('substitutes several distinct fields more than once in source order', () => {
    const fields = { PersonFirstName: 'John', PersonLastName: 'Smith' };
    const template = 'Email for ${PersonFirstName} ${PersonLastName} is ${PersonFirstName}.${PersonLastName}@gmail.com';

    expect(new PlaceholderService().resolvePlaceholders(fields, template))
      .toBe('Email for John Smith is John.Smith@gmail.com');
  });
  it('does not resolve placeholder IDs containing unsupported special characters', () => {
    const fields = { _1: 'one', '%2': 'two', '?3': { field: 'value' }, $4: 'four', _5: 'five' };

    expect(new PlaceholderService().resolvePlaceholders(fields, '${_1} ${%2} ${?3} ${$4} {_5}')).toBe('one    {_5}');
  });
  it('clears nested placeholders while resolving their valid neighboring placeholder', () => {
    const fields = { _1_one: 'one' };
    const template = 'This ${_1_one} but not this ${${_1_one}} and not this ${field${_1_one}field} but this ${_1_one} too';

    expect(new PlaceholderService().resolvePlaceholders(fields, template))
      .toBe('This one but not this  and not this  but this one too');
  });
  it('preserves an incomplete placeholder and resolves a complete neighboring placeholder', () => {
    const fields = { _1_one: '${_1_one}', _2_two: 'two', three: 'three' };
    const template = '${_1_one ${_2_two} {three}';

    expect(new PlaceholderService().resolvePlaceholders(fields, template)).toBe('${_1_one two {three}');
  });
  it('substitutes multi-select codes with their display labels', () => {
    const fields = { _1_one: ['code1', 'code2'], '_1_one---LABEL': ['label1', 'label2'], _3_three: 'simpleValue' };

    expect(new PlaceholderService().resolvePlaceholders(fields, '${_1_one} ${_3_three}')).toBe('label1, label2 simpleValue');
  });
  it('resolves nested complex leaf values and leaves non-leaf values empty', () => {
    const fields = {
      complex: {
        nested: 'nested value', nested2: 'nested value2', nested3: { doubleNested: 'double nested' }
      }
    };
    const template = '${complex.nested} and ${complex.nested2} and ${complex.nested3} and ${complex.nested3.doubleNested}';

    expect(new PlaceholderService().resolvePlaceholders(fields, template))
      .toBe('nested value and nested value2 and  and double nested');
  });
  it('does not resolve complex objects or incomplete dotted paths as leaf values', () => {
    const fields = { complex: { nested: { doubleNested: 'double nested' } } };
    const template = '${complex} and ${complex.nested} and ${complex.nested.} and ${complex.nested.double} and ${complex.nested.doubleNested}';

    expect(new PlaceholderService().resolvePlaceholders(fields, template)).toBe(' and  and  and  and double nested');
  });
  it('resolves each nested complex collection row in order', () => {
    const fields = { topComplex: { field: 'value', collection: [
      { value: { complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } } },
      { value: { complex: { nested: 'nested value2', nested2: { doubleNested: { trippleNested: 'tripple nested8' } } } } },
      { value: { complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } } }
    ] } };
    const template = '${topComplex.field} and ${topComplex.collection.complex.nested} and ${topComplex.collection.complex.nested2.doubleNested.trippleNested}';
    const expected = ['value and nested value1 and tripple nested7', 'value and nested value2 and tripple nested8', 'value and nested value3 and tripple nested9'].join('\n___\n');

    expect(new PlaceholderService().resolvePlaceholders(fields, template)).toBe(expected);
  });
  it('keeps null nested collection leaves empty without dropping the other row values', () => {
    const fields = { topComplex: { field: 'value', collection: [
      { value: { complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } } },
      { value: { complex: { nested2: { doubleNested: { trippleNested: 'tripple nested8' } } } } },
      { value: { complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } } }
    ] } };
    const template = '${topComplex.field} and ${topComplex.collection.complex.nested} and ${topComplex.collection.complex.nested2.doubleNested.trippleNested}';
    const expected = ['value and nested value1 and tripple nested7', 'value and  and tripple nested8', 'value and nested value3 and tripple nested9'].join('\n___\n');

    expect(new PlaceholderService().resolvePlaceholders(fields, template)).toBe(expected);
  });
  it('does not substitute nested collection placeholders that stop before a leaf', () => {
    const fields = { topComplex: { collection: [
      { value: { complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } } },
      { value: { complex: { nested: 'nested value2', nested2: { doubleNested: { trippleNested: 'tripple nested8' } } } } },
      { value: { complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } } }
    ] } };
    const template = '${topComplex.collection.complex} and ${topComplex.collection.complex.nested2.doubleNested}';

    expect(new PlaceholderService().resolvePlaceholders(fields, template)).toBe(' and ');
  });
  it('substitutes simple text and number collection values', () => {
    const textFields = { _1_one: [{ value: 'value1' }, { value: 'value2' }], _3_three: 'simpleValue' };
    const numberFields = { _1_one: [{ value: 35 }, { value: 45 }], _3_three: 'simpleValue' };

    expect(new PlaceholderService().resolvePlaceholders(textFields, '${_1_one} ${_3_three}')).toBe('value1, value2 simpleValue');
    expect(new PlaceholderService().resolvePlaceholders(numberFields, '${_1_one} ${_3_three}')).toBe('35, 45 simpleValue');
  });
  it('leaves complex and nested collection values empty while resolving simple siblings', () => {
    const fields = {
      complex: [{ value: { id: 'complex1' } }, { value: { id: 'complex2' } }],
      nested: [{ value: [{ value: { id: 'nested1' } }] }, { value: [{ value: { id: 'nested2' } }] }],
      simple: 'simpleValue'
    };

    expect(new PlaceholderService().resolvePlaceholders(fields, '${complex} ${simple}')).toBe(' simpleValue');
    expect(new PlaceholderService().resolvePlaceholders(fields, '${nested} ${simple}')).toBe(' simpleValue');
  });
  it('resolves direct collection-of-complex leaves in row order', () => {
    const fields = { collection: [
      { value: { complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } } },
      { value: { complex: { nested: 'nested value2', nested2: { doubleNested: { trippleNested: 'tripple nested8' } } } } },
      { value: { complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } } }
    ] };
    const template = '${collection.complex.nested} and ${collection.complex.nested2.doubleNested.trippleNested}';
    const expected = ['nested value1 and tripple nested7', 'nested value2 and tripple nested8', 'nested value3 and tripple nested9'].join('\n___\n');

    expect(new PlaceholderService().resolvePlaceholders(fields, template)).toBe(expected);
  });
  it('preserves empty direct collection leaves while keeping populated siblings', () => {
    const fields = { collection: [
      { value: { complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } } },
      { value: { complex: { nested2: { doubleNested: { trippleNested: 'tripple nested8' } } } } },
      { value: { complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } } }
    ] };
    const template = '${collection.complex.nested} and ${collection.complex.nested2.doubleNested.trippleNested}';
    const expected = ['nested value1 and tripple nested7', ' and tripple nested8', 'nested value3 and tripple nested9'].join('\n___\n');

    expect(new PlaceholderService().resolvePlaceholders(fields, template)).toBe(expected);
  });
  it('does not resolve direct collection paths that end before a leaf value', () => {
    const fields = { collection: [
      { value: { complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } } },
      { value: { complex: { nested: 'nested value2', nested2: { doubleNested: { trippleNested: 'tripple nested8' } } } } },
      { value: { complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } } }
    ] };
    const template = '${collection.complex} and ${collection.complex.nested2.doubleNested}';

    expect(new PlaceholderService().resolvePlaceholders(fields, template)).toBe(' and ');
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

    const sourceFields = [
      { id: 'FirstNameId', label: 'First name', value: 'John', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' } },
      { id: 'LastNameId', label: 'Last name', value: 'West', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' } },
      { id: 'Case_ReferenceId', label: 'Case_Reference', value: '123456', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' } }
    ] as unknown as Parameters<CcdCaseTitlePipe['transform']>[1];
    const sourceForm = new FormGroup({ data: new FormGroup({
      FirstNameId: new FormControl(), LastNameId: new FormControl(), Case_ReferenceId: new FormControl()
    }) });
    expect(pipe.transform('# ${Case_ReferenceId}: ${LastNameId}', sourceFields, sourceForm)).toBe('# 123456: West');
    expect(pipe.transform('# ${Case_ReferenceId}: ${FirstNameId}', sourceFields, sourceForm)).toBe('# 123456: John');
  });
});
