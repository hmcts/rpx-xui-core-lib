import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  FieldReadModule,
  ReadDynamicListFieldComponent,
  ReadDynamicMultiSelectListFieldComponent,
  ReadDynamicRadioListFieldComponent,
  provideCoreMarkdown
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { afterEach, expect, it, vi } from 'vitest';
import { BehaviorSubject, of } from 'rxjs';

export const registered = true;

const ITEMS = [
  { code: 'M', label: 'Male', order: 1 },
  { code: 'F', label: 'Female', order: 2 },
  { code: 'O', label: 'Other', order: 3 }
];
const FORMATTED_ITEMS = [
  { code: 'F', label: 'Female (formatted)', order: 1 },
  { code: 'M', label: 'Male (formatted)', order: 2 }
];
const fixtures: ComponentFixture<unknown>[] = [];

afterEach(() => {
  for (const fixture of fixtures.splice(0)) fixture.destroy();
  TestBed.resetTestingModule();
});

function dynamicField(type: 'FixedList' | 'DynamicList' | 'DynamicRadioList' | 'DynamicMultiSelectList', value: unknown, items?: typeof ITEMS): CaseField {
  const field = Object.assign(new CaseField(), {
    id: 'dynamic-choice',
    label: 'Gender',
    display_context: 'READONLY',
    metadata: false,
    field_type: Object.assign(new FieldType(), {
      id: 'Gender',
      type,
      ...(type === 'FixedList' ? { fixed_list_items: items ?? ITEMS } : {})
    }),
  });
  if (items && type !== 'FixedList') field.list_items = items;
  field.value = value;
  return field;
}

async function render<T>(component: new (...args: never[]) => T, field: CaseField, afterFirstDetect?: (instance: T) => void): Promise<ComponentFixture<T>> {
  await TestBed.configureTestingModule({
    imports: [FieldReadModule],
    providers: [
      provideRouter([]),
      provideCoreMarkdown(),
      {
        provide: RpxTranslationService,
        useValue: {
          language$: new BehaviorSubject('en'),
          language: 'en',
          getTranslation$: (phrase: string) => of(phrase)
        }
      }
    ]
  }).compileComponents();
  const fixture = TestBed.createComponent(component);
  fixtures.push(fixture as ComponentFixture<unknown>);
  (fixture.componentInstance as T & { caseField: CaseField }).caseField = field;
  fixture.detectChanges();
  afterFirstDetect?.(fixture.componentInstance);
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

function text(fixture: ComponentFixture<unknown>): string {
  return (fixture.nativeElement as HTMLElement).textContent?.trim() ?? '';
}

it('DynamicList read-field parity renders fixed-list value label', async () => {
  const field = dynamicField('FixedList', 'F');
  expect(text(await render(ReadDynamicListFieldComponent, field))).toBe('Female');
});

it('DynamicList read-field parity renders undefined value as empty', async () => {
  const field = dynamicField('FixedList', undefined);
  expect(text(await render(ReadDynamicListFieldComponent, field))).toBe('');
});

it('DynamicList read-field parity renders null value as empty', async () => {
  const field = dynamicField('FixedList', null);
  expect(text(await render(ReadDynamicListFieldComponent, field))).toBe('');
});

it('DynamicList read-field parity resolves a DynamicList code from list_items', async () => {
  const field = dynamicField('DynamicList', {
    value: { code: 'F', label: 'Female' },
    list_items: ITEMS
  });
  expect(text(await render(ReadDynamicListFieldComponent, field))).toBe('Female');
});

it('DynamicMultiSelect read-field parity omits undefined value', async () => {
  const field = dynamicField('DynamicMultiSelectList', undefined);
  field.list_items = ITEMS;
  const fixture = await render(ReadDynamicMultiSelectListFieldComponent, field);
  expect((fixture.nativeElement as HTMLElement).querySelectorAll('ccd-markdown')).toHaveLength(0);
});

it('DynamicMultiSelect read-field parity omits null value', async () => {
  const field = dynamicField('DynamicMultiSelectList', null);
  field.list_items = ITEMS;
  const fixture = await render(ReadDynamicMultiSelectListFieldComponent, field);
  expect((fixture.nativeElement as HTMLElement).querySelectorAll('ccd-markdown')).toHaveLength(0);
});

it('DynamicMultiSelect read-field parity omits empty selection', async () => {
  const field = dynamicField('DynamicMultiSelectList', null);
  field.list_items = ITEMS;
  field.value = [];
  const fixture = await render(ReadDynamicMultiSelectListFieldComponent, field);
  expect((fixture.nativeElement as HTMLElement).querySelectorAll('ccd-markdown')).toHaveLength(0);
});

it('DynamicMultiSelect read-field parity restores formatted list items when list_items is null', async () => {
  const field = dynamicField('DynamicMultiSelectList', null);
  field._list_items = ITEMS;
  field.value = null;
  field._list_items = null;
  field.formatted_value = { value: [FORMATTED_ITEMS[0]], list_items: FORMATTED_ITEMS };
  const fixture = await render(ReadDynamicMultiSelectListFieldComponent, field);
  expect(field.list_items).toEqual(FORMATTED_ITEMS);
  expect(text(fixture)).toContain('Female (formatted)');
});

it('DynamicMultiSelect read-field parity restores formatted value when case value is null', async () => {
  const field = dynamicField('DynamicMultiSelectList', null);
  field._list_items = ITEMS;
  field.formatted_value = { value: [FORMATTED_ITEMS[0]] };
  await render(ReadDynamicMultiSelectListFieldComponent, field);
  expect(field.value).toEqual([FORMATTED_ITEMS[0]]);
});

it('DynamicMultiSelect read-field parity applies an empty formatted fallback and renders no choices when case value is null', async () => {
  const field = dynamicField('DynamicMultiSelectList', null);
  field.formatted_value = { value: [] };
  const valueSetter = vi.spyOn(CaseField.prototype, 'value', 'set');
  try {
    const fixture = await render(ReadDynamicMultiSelectListFieldComponent, field);
    expect(valueSetter).toHaveBeenCalledWith([]);
    expect(field.value).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('ccd-markdown')).toHaveLength(0);
  } finally {
    valueSetter.mockRestore();
  }
});

it('DynamicRadioList read-field parity resolves raw code to its label', async () => {
  const field = dynamicField('DynamicRadioList', 'F', ITEMS);
  expect(text(await render(ReadDynamicRadioListFieldComponent, field))).toBe('Female');
});

it('DynamicRadioList read-field parity restores list_items from formatted data', async () => {
  const field = dynamicField('DynamicRadioList', undefined);
  field.formatted_value = { code: ITEMS[1], list_items: ITEMS };
  field._list_items = null;
  const baseline = dynamicField('DynamicRadioList', 'F', ITEMS);
  const fixture = await render(ReadDynamicRadioListFieldComponent, baseline, instance => {
    const component = instance as ReadDynamicRadioListFieldComponent;
    component.caseField = field;
    component.ngOnInit();
    field.value = 'F';
  });
  expect(field.list_items).toEqual(ITEMS);
  expect(text(fixture)).toBe('Female');
});

it('DynamicRadioList read-field parity restores list_items from wrapped value', async () => {
  const field = dynamicField('DynamicRadioList', { code: 'F', list_items: ITEMS });
  const baseline = dynamicField('DynamicRadioList', 'F', ITEMS);
  const fixture = await render(ReadDynamicRadioListFieldComponent, baseline, instance => {
    const component = instance as ReadDynamicRadioListFieldComponent;
    component.caseField = field;
    component.ngOnInit();
    field.value = 'F';
  });
  expect(field.list_items).toEqual(ITEMS);
  expect(text(fixture)).toBe('Female');
});

it('DynamicRadioList read-field parity renders undefined value as empty', async () => {
  const field = dynamicField('DynamicRadioList', undefined, ITEMS);
  expect(text(await render(ReadDynamicRadioListFieldComponent, field))).toBe('');
});

it('DynamicRadioList read-field parity renders null value as empty', async () => {
  const field = dynamicField('DynamicRadioList', null, ITEMS);
  expect(text(await render(ReadDynamicRadioListFieldComponent, field))).toBe('');
});
