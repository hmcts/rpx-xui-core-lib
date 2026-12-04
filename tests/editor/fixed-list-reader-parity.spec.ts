import { Pipe, type PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  FixedListPipe,
  FixedRadioListPipe,
  ReadFixedListFieldComponent,
  ReadFixedRadioListFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;

const ITEMS = [
  { code: 'M', label: 'Male', order: 1 },
  { code: 'F', label: 'Female', order: 2 },
  { code: 'O', label: 'Other', order: 3 }
];

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: string): string { return value; }
}

function caseField(type: 'FixedList' | 'FixedRadioList', value: unknown): CaseField {
  return Object.assign(new CaseField(), {
    id: 'gender',
    label: 'Gender',
    display_context: 'READONLY',
    metadata: false,
    value,
    field_type: Object.assign(new FieldType(), {
      id: 'Gender',
      type,
      fixed_list_items: ITEMS
    })
  });
}

async function renderedValue(type: 'FixedList' | 'FixedRadioList', value: unknown): Promise<string> {
  await TestBed.configureTestingModule({
    declarations: [
      ReadFixedListFieldComponent,
      ReadFixedRadioListFieldComponent,
      FixedListPipe,
      FixedRadioListPipe,
      TranslateStub,
    ]
  }).compileComponents();

  const fixture = type === 'FixedList'
    ? TestBed.createComponent(ReadFixedListFieldComponent)
    : TestBed.createComponent(ReadFixedRadioListFieldComponent);
  fixture.componentInstance.caseField = caseField(type, value);
  fixture.detectChanges();
  const output = (fixture.nativeElement as HTMLElement).textContent ?? '';
  fixture.destroy();
  return output;
}

afterEach(() => TestBed.resetTestingModule());

describe('Fixed choice reader migration contract', () => {
  it.each([
    ['FixedList', 'F', 'Female'],
    ['FixedList', undefined, ''],
    ['FixedList', null, ''],
    ['FixedRadioList', 'F', 'Female'],
    ['FixedRadioList', undefined, ''],
    ['FixedRadioList', null, '']
  ] as const)('%s reader renders %s as "%s"', async (type, value, expected) => {
    await expect(renderedValue(type, value)).resolves.toBe(expected);
  });

  it.each([
    ['matching code', 'F', 'Female'],
    ['unknown code', 'X', ''],
    ['undefined code', undefined, ''],
    ['null code', null, '']
  ] as const)('FixedListPipe maps %s to its display label', (_description, value, expected) => {
    expect(new FixedListPipe().transform(value as string, ITEMS)).toBe(expected);
  });
});
