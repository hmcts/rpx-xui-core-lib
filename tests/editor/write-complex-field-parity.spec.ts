import { CommonModule } from '@angular/common';
import { Component, Input, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FormValidatorsService, WriteComplexFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { IsCompoundPipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FieldsFilterPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/complex/fields-filter.pipe';

export const registered = true;

@Component({ selector: 'ccd-field-write', standalone: false, template: '' })
class FieldWriteStub {
  @Input() caseField!: CaseField;
  @Input() caseFields: CaseField[] = [];
  @Input() formGroup!: FormGroup;
  @Input() parent!: FormGroup;
  @Input() idPrefix = '';
  @Input() hidden = false;
  @Input() isExpanded = false;
  @Input() isInSearchBlock = false;
}

@Component({ selector: 'ccd-field-read', standalone: false, template: '' })
class FieldReadStub {
  @Input() caseField!: CaseField;
  @Input() caseFields: CaseField[] = [];
  @Input() formGroup!: FormGroup;
  @Input() withLabel = false;
}

@Pipe({ name: 'ccdFieldLabel', standalone: false })
class FieldLabelStub implements PipeTransform {
  transform(field: CaseField): string {
    return field.label ? `${field.label}${field.display_context?.toUpperCase() === 'OPTIONAL' ? ' (Optional)' : ''}` : '';
  }
}

@Pipe({ name: 'ccdIsReadOnly', standalone: false })
class ReadOnlyStub implements PipeTransform {
  transform(field: CaseField): boolean { return field?.display_context?.toUpperCase() === 'READONLY'; }
}

@Component({ standalone: false, template: `
  <ccd-write-complex-type-field [caseField]="field" [caseFields]="caseFields" [formGroup]="form"
    [ignoreMandatory]="ignoreMandatory" />
` })
class ComplexWriterHost {
  field!: CaseField;
  caseFields: CaseField[] = [];
  form = new FormGroup({});
  ignoreMandatory = true;
}

function child(id: string, options: Partial<CaseField> & { typeId?: string; type?: string } = {}): CaseField {
  const { typeId = 'Text', type = 'Text', ...rest } = options;
  return Object.assign(new CaseField(), {
    id,
    label: id,
    display_context: 'OPTIONAL',
    value: id === 'AddressLine1' ? '' : `${id} value`,
    ...rest,
    field_type: { id: typeId, type }
  });
}

function complexField(children: CaseField[], options: Partial<CaseField> & { typeId?: string } = {}): CaseField {
  const { typeId = 'Complex', ...rest } = options;
  return Object.assign(new CaseField(), {
    id: 'details', label: 'Details', display_context: 'OPTIONAL',
    value: Object.fromEntries(children.map(field => [field.id, field.value])),
    ...rest,
    field_type: { id: typeId, type: 'Complex', complex_fields: children }
  });
}

const addValidators = vi.fn((_field: CaseField, control: FormGroup | FormControl) => control);

async function mount(field: CaseField): Promise<ComponentFixture<ComplexWriterHost>> {
  addValidators.mockClear();
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [ComplexWriterHost, WriteComplexFieldComponent, FieldsFilterPipe,
      FieldWriteStub, FieldReadStub, FieldLabelStub, ReadOnlyStub],
    providers: [IsCompoundPipe, { provide: FormValidatorsService, useValue: { addValidators } }]
  }).compileComponents();
  const fixture = TestBed.createComponent(ComplexWriterHost);
  fixture.componentInstance.field = field;
  fixture.componentInstance.caseFields = [field];
  fixture.detectChanges();
  return fixture;
}

describe('Toolkit write-complex component parity', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('registers child controls, retains empty values and renders the parent label', async () => {
    const first = child('first', { value: 'Ada' });
    const empty = child('empty', { value: '' });
    const field = complexField([first, empty], { label: 'Person details' });
    const fixture = await mount(field);
    const writer = fixture.debugElement.query(By.directive(WriteComplexFieldComponent))
      .componentInstance as WriteComplexFieldComponent;

    expect((fixture.nativeElement as HTMLElement).querySelector('legend h2')?.textContent?.trim())
      .toBe('Person details (Optional)');
    expect(writer.complexGroup.get('first')?.value).toBe('Ada');
    expect(writer.complexGroup.get('empty')?.value).toBeNull();
    expect(fixture.debugElement.queryAll(By.directive(FieldWriteStub)).map(item => item.componentInstance.caseField.id))
      .toEqual(['first', 'empty']);
  });

  it('renders distinct Address child values and labels while retaining missing siblings', async () => {
    const children = [
      child('AddressLine1', { label: 'Line 1', value: undefined }),
      child('AddressLine2', { label: 'Line 2', value: undefined }),
      child('AddressPostcode', { label: 'Post code', value: undefined })
    ];
    children[2].field_type = {
      id: 'Postcode', type: 'Complex',
      complex_fields: [
        child('PostcodeCity', { label: 'City', value: undefined }),
        child('PostcodeCountry', { label: 'Country', value: undefined })
      ]
    };
    const postcode = { PostcodeCity: 'London', PostcodeCountry: 'UK' };
    const field = complexField(children, { id: 'SomeFieldId', label: 'Complex Field', typeId: 'IAmVeryComplex', value: {
      AddressLine1: 'Flat 9', AddressLine2: '111 East India road', AddressPostcode: postcode
    } });
    const fixture = await mount(field);
    const writer = fixture.debugElement.query(By.directive(WriteComplexFieldComponent))
      .componentInstance as WriteComplexFieldComponent;
    const rendered = fixture.debugElement.queryAll(By.directive(FieldWriteStub))
      .map(item => item.componentInstance.caseField as CaseField);

    expect(rendered.map(item => ({ id: item.id, label: item.label, context: item.display_context,
      type: item.field_type, value: item.value })))
      .toEqual(children.map(item => ({
        id: item.id, label: item.label, context: 'OPTIONAL', type: item.field_type,
        value: field.value[item.id as keyof typeof field.value]
      })));
    expect(writer.complexGroup.get('AddressPostcode')?.value).toEqual(postcode);
    expect(writer.complexGroup.value).toEqual(field.value);

    const missing = complexField(children.map(item => child(item.id, { label: item.label, value: undefined })),
      { typeId: 'AddressUK', value: { AddressLine1: 'Flat 9' } });
    TestBed.resetTestingModule();
    const missingFixture = await mount(missing);
    const missingRows = missingFixture.debugElement.queryAll(By.directive(FieldWriteStub))
      .map(item => item.componentInstance.caseField as CaseField);
    expect(missingRows.map(item => item.id)).toEqual(['AddressLine1', 'AddressLine2', 'AddressPostcode']);
    expect(missingRows.map(item => item.label)).toEqual(children.map(item => item.label));
    expect(missingRows.map(item => item.value)).toEqual(['Flat 9', undefined, undefined]);
  });

  it('reuses an existing child control and registers a new child control', async () => {
    const existing = child('existing', { value: 'preserved value' });
    const fixture = await mount(complexField([existing]));
    const writer = fixture.debugElement.query(By.directive(WriteComplexFieldComponent))
      .componentInstance as WriteComplexFieldComponent;
    const existingControl = writer.complexGroup.get('existing');
    expect(existingControl).not.toBeNull();
    const addControl = vi.spyOn(writer.complexGroup, 'addControl');

    expect(writer.buildField(existing)).toBe(existing);
    expect(addControl).not.toHaveBeenCalled();
    expect(writer.complexGroup.get('existing')).toBe(existingControl);
    expect(existingControl?.value).toBe('preserved value');

    const added = child('added', { value: 'new value' });
    expect(writer.buildField(added)).toBe(added);
    const addedControl = writer.complexGroup.get('added');
    expect(addedControl).not.toBeNull();
    expect(addControl).toHaveBeenCalledOnce();
    expect(addControl).toHaveBeenCalledWith('added', addedControl);
    expect(addedControl?.value).toBe('new value');
    expect((addedControl as typeof addedControl & { caseField?: CaseField })?.caseField).toBe(added);
  });

  it('invokes validator registration for mandatory AddressLine1 TextMax150 and not sibling lines', async () => {
    const line1 = child('AddressLine1', { typeId: 'TextMax150', display_context: 'MANDATORY', value: '' });
    const line2 = child('AddressLine2', { display_context: 'MANDATORY', value: '' });
    const otherMax150 = child('AddressLine3', { typeId: 'TextMax150', display_context: 'MANDATORY', value: '' });
    const field = complexField([line1, line2, otherMax150], { typeId: 'AddressUK' });
    const fixture = await mount(field);
    const writer = fixture.debugElement.query(By.directive(WriteComplexFieldComponent))
      .componentInstance as WriteComplexFieldComponent;

    expect(addValidators.mock.calls).toHaveLength(2);
    expect(addValidators.mock.calls[0][0]).toBe(field);
    expect(addValidators.mock.calls[0][1]).toBe(writer.complexGroup);
    expect(addValidators.mock.calls[1][0]).toMatchObject({
      id: 'AddressLine1', display_context: 'MANDATORY', field_type: { id: 'TextMax150' }
    });
    expect(addValidators.mock.calls[1][1]).toBe(writer.complexGroup.get('AddressLine1'));
    expect(writer.complexGroup.get('AddressLine1')).toBeInstanceOf(FormControl);
    expect(addValidators.mock.calls.map(([validatedField]) => validatedField.id)).toEqual(['details', 'AddressLine1']);
  });

  it('inherits retain_hidden_value from an Address parent', async () => {
    const addressChildren = [child('AddressLine1'), child('AddressLine2')];
    await mount(complexField(addressChildren, { typeId: 'AddressUK', retain_hidden_value: true }));
    expect(addressChildren.map(field => field.retain_hidden_value)).toEqual([true, true]);
  });

  it('does not inherit retain_hidden_value from a generic Complex parent', async () => {
    const genericChildren = [child('AddressLine1'), child('AddressLine2')];
    await mount(complexField(genericChildren, { retain_hidden_value: true }));
    expect(genericChildren.map(field => field.retain_hidden_value)).toEqual([undefined, undefined]);
  });

  it('routes collection children by display context and preserves collection metadata', async () => {
    const readonly = child('readonlyItems', {
      typeId: 'TextCollection', type: 'Collection', display_context: 'READONLY', value: ['read value']
    });
    readonly.field_type.collection_field_type = { id: 'Text', type: 'Text' };
    const writable = child('writableItems', {
      typeId: 'TextCollection', type: 'Collection', value: ['write value']
    });
    writable.field_type.collection_field_type = { id: 'Text', type: 'Text' };
    const fixture = await mount(complexField([readonly, writable]));

    const readChildren = fixture.debugElement.queryAll(By.directive(FieldReadStub))
      .map(item => item.componentInstance.caseField as CaseField);
    const writeChildren = fixture.debugElement.queryAll(By.directive(FieldWriteStub))
      .map(item => item.componentInstance.caseField as CaseField);

    expect(readChildren.map(field => ({
      id: field.id,
      displayContext: field.display_context,
      fieldTypeId: field.field_type.id,
      type: field.field_type.type,
      collectionFieldType: field.field_type.collection_field_type?.type,
      value: field.value
    }))).toEqual([{
      id: 'readonlyItems', displayContext: 'READONLY', fieldTypeId: 'TextCollection', type: 'Collection',
      collectionFieldType: 'Text', value: ['read value']
    }]);
    expect(writeChildren.map(field => ({
      id: field.id,
      displayContext: field.display_context,
      fieldTypeId: field.field_type.id,
      type: field.field_type.type,
      collectionFieldType: field.field_type.collection_field_type?.type,
      value: field.value
    }))).toEqual([{
      id: 'writableItems', displayContext: 'OPTIONAL', fieldTypeId: 'TextCollection', type: 'Collection',
      collectionFieldType: 'Text', value: ['write value']
    }]);
  });
});
