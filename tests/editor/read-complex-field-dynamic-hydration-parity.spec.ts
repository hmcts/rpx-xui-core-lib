import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { CaseField, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  FieldReadModule,
  PaletteContext,
  PlaceholderService,
  READ_FIELD_RESOLVER,
  ReadComplexFieldCollectionTableComponent,
  ReadComplexFieldComponent,
  ReadComplexFieldRawComponent,
  ReadComplexFieldTableComponent,
  ReadTextFieldComponent,
  provideCoreMarkdown
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslatePipe, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;

type ComplexReader =
  ReadComplexFieldTableComponent | ReadComplexFieldRawComponent | ReadComplexFieldCollectionTableComponent;

const complexReaders: Type<ComplexReader>[] = [
  ReadComplexFieldTableComponent,
  ReadComplexFieldRawComponent,
  ReadComplexFieldCollectionTableComponent
];

function newComplexField(value: unknown): CaseField {
  const addressLine = (id: string, label: string) => Object.assign(new CaseField(), {
    id, label, display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' }
  });
  return Object.assign(new CaseField(), {
    id: 'AComplexField',
    label: 'Complex Field',
    metadata: false,
    display_context: 'OPTIONAL',
    field_type: {
      id: 'Complex',
      type: 'Complex',
      complex_fields: [addressLine('AddressLine1', 'Line 1'), addressLine('AddressLine2', 'Line 2')]
    },
    value
  });
}

async function detectWrapper(fixture: ComponentFixture<ReadComplexFieldComponent>) {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

async function renderWrapper(field: CaseField, formGroup: FormGroup = new FormGroup({})) {
  await TestBed.configureTestingModule({
    imports: [FieldReadModule],
    providers: [
      provideRouter([]),
      provideCoreMarkdown(),
      FieldsUtils,
      PlaceholderService,
      { provide: READ_FIELD_RESOLVER, useValue: { resolve: () => ReadTextFieldComponent } },
      { provide: RpxTranslatePipe, useValue: { transform: (phrase: string) => phrase } },
      {
        provide: RpxTranslationService,
        useValue: {
          language: 'en', language$: new BehaviorSubject('en'),
          getTranslation$: (phrase: string) => of(phrase)
        }
      }
    ]
  }).compileComponents();
  const fixture = TestBed.createComponent(ReadComplexFieldComponent);
  const root = new FormGroup({ data: new FormGroup({}) });
  fixture.componentRef.setInput('caseField', field);
  fixture.componentRef.setInput('context', null);
  fixture.componentRef.setInput('formGroup', formGroup);
  fixture.componentRef.setInput('topLevelFormGroup', root.controls.data);
  await detectWrapper(fixture);
  return fixture;
}

function expectReader(
  fixture: ComponentFixture<ReadComplexFieldComponent>, expectedReader: Type<ComplexReader>,
  field: CaseField, context: PaletteContext | null
) {
  for (const reader of complexReaders) {
    expect(fixture.debugElement.queryAll(By.directive(reader))).toHaveLength(reader === expectedReader ? 1 : 0);
  }
  const rendered = fixture.debugElement.query(By.directive(expectedReader)).componentInstance as ComplexReader;
  expect(rendered.caseField).toBe(field);
  expect(rendered.context).toBe(context);
}

describe('Toolkit ReadComplexField wrapper parity', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('forwards the same field to the table for null and default contexts, then switches to raw after initialization', async () => {
    const field = newComplexField({ AddressLine1: '1 West', AddressLine2: 'South' });
    const fixture = await renderWrapper(field);
    expectReader(fixture, ReadComplexFieldTableComponent, field, null);

    fixture.componentRef.setInput('context', PaletteContext.DEFAULT);
    await detectWrapper(fixture);
    expectReader(fixture, ReadComplexFieldTableComponent, field, PaletteContext.DEFAULT);

    fixture.componentRef.setInput('context', PaletteContext.CHECK_YOUR_ANSWER);
    await detectWrapper(fixture);
    expectReader(fixture, ReadComplexFieldRawComponent, field, PaletteContext.CHECK_YOUR_ANSWER);
    const content = (fixture.nativeElement as HTMLElement).querySelector('dl.complex-raw');
    expect(content?.textContent).toContain('1 West');
  });

  it('honours a table display parameter and forwards the field and table context to the collection table', async () => {
    const field = newComplexField([{ id: 'address-1', value: { AddressLine1: '1 West', AddressLine2: 'South' } }]);
    field.display_context_parameter = '#TABLE(AddressLine1, AddressLine2)';
    const fixture = await renderWrapper(field);
    expectReader(fixture, ReadComplexFieldCollectionTableComponent, field, PaletteContext.TABLE_VIEW);
    const row = (fixture.nativeElement as HTMLElement).querySelector('.new-table-row');
    expect(row?.textContent).toContain('1 West');
    expect(row?.textContent).toContain('South');
  });

  it('registers the readonly complex value by identity in the supplied form group', async () => {
    const value = { AddressLine1: '1 West', AddressLine2: 'South' };
    const field = newComplexField(value);
    const formGroup = new FormGroup({});
    const fixture = await renderWrapper(field, formGroup);

    expect(formGroup.get(field.id)?.value).toBe(value);
    expect(fixture.componentInstance.topLevelFormGroup.get(field.id)).toBeNull();
  });
});

describe('Toolkit ReadComplexField dynamic-list hydration parity', () => {
  it('copies parent list items and selected values into dynamic complex children', () => {
    type DynamicListValue = {
      list_items: Array<string | { code: string; label: string }>;
      value: string | { code: string; label: string };
    };
    type ComplexFieldValues = {
      DynamicListWithValue: DynamicListValue;
      DynamicListWithCode: DynamicListValue;
      DynamicListWithNoCaseFieldValue: null;
    };

    const values: ComplexFieldValues = {
      DynamicListWithValue: {
        list_items: ['One', 'Two'],
        value: 'One'
      },
      DynamicListWithCode: {
        list_items: [
          { code: '1', label: 'One' },
          { code: '2', label: 'Two' }
        ],
        value: { code: '1', label: 'One' }
      },
      DynamicListWithNoCaseFieldValue: null
    };
    const child = (id: string) => ({ id, isDynamic: () => true }) as unknown as CaseField;
    const withValue = child('DynamicListWithValue');
    const withCode = child('DynamicListWithCode');
    const withoutValue = child('DynamicListWithNoCaseFieldValue');
    const parent = {
      value: values,
      field_type: { complex_fields: [withValue, withCode, withoutValue] }
    } as unknown as CaseField;

    const component = new ReadComplexFieldComponent();
    component.caseField = parent;
    component.ngOnInit();

    expect(withValue.parent).toBe(parent);
    expect(withValue.list_items).toEqual(values.DynamicListWithValue.list_items);
    expect(withValue.value).toEqual({
      list_items: values.DynamicListWithValue.list_items,
      value: 'One'
    });

    expect(withCode.parent).toBe(parent);
    expect(withCode.list_items).toEqual(values.DynamicListWithCode.list_items);
    expect(withCode.value).toEqual({
      list_items: values.DynamicListWithCode.list_items,
      value: '1'
    });

    expect(withoutValue.parent).toBe(parent);
    expect(withoutValue.list_items).toBeUndefined();
    expect(withoutValue.value).toEqual({ list_items: undefined, value: undefined });
  });
});
