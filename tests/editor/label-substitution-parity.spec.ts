import { FormControl, FormGroup } from '@angular/forms';
import { CaseField, FieldType, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { FieldTypeEnum } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { LabelSubstitutorDirective, PlaceholderService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import type { RpxLanguage, RpxTranslatePipe, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject } from 'rxjs';
import { describe, expect, it } from 'vitest';

export const registered = true;

type ListItem = { code: string; label: string };

function field(
  id: string,
  type: FieldTypeEnum,
  value: unknown,
  fixedListItems: ListItem[] = [],
  displayContext = 'READONLY'
): CaseField {
  return Object.assign(new CaseField(), {
    id,
    label: id,
    value,
    display_context: displayContext,
    field_type: Object.assign(new FieldType(), {
      id: type,
      type,
      fixed_list_items: fixedListItems
    })
  });
}

function substituteLabel(
  sourceField: CaseField,
  formValue?: unknown
): string {
  const language$ = new BehaviorSubject<RpxLanguage>('en');
  const translationService = {
    language$,
    get language() { return language$.value; }
  };
  const translatePipe = { transform: (value: string) => value } as unknown as RpxTranslatePipe;
  const directive = new LabelSubstitutorDirective(
    new FieldsUtils(),
    new PlaceholderService(),
    translatePipe,
    translationService as unknown as RpxTranslationService
  );
  const labelTemplate = 'Summary: ${' + sourceField.id + '}';
  directive.caseField = Object.assign(field('summary', 'Text', ''), { label: labelTemplate });
  sourceField.display_context = formValue === undefined ? 'READONLY' : 'OPTIONAL';
  directive.contextFields = [sourceField];
  directive.formGroup = formValue === undefined
    ? new FormGroup({})
    : new FormGroup({ [sourceField.id]: new FormControl(formValue) });

  directive.ngOnInit();
  const result = directive.caseField.label;
  directive.ngOnDestroy();
  language$.complete();
  return result;
}

const options: ListItem[] = [
  { code: 'A', label: 'Option A' },
  { code: 'B', label: 'Option B' },
  { code: 'C', label: 'Option C' }
];

describe('LabelSubstitutor directive typed-value parity', () => {
  it('interpolates a read-only FixedList case value as its display label', () => {
    expect(substituteLabel(field('priority', 'FixedList', 'B', options))).toBe('Summary: Option B');
  });

  it('uses the editable FixedList form value instead of the saved case value', () => {
    expect(substituteLabel(field('priority', 'FixedList', 'B', options), 'A')).toBe('Summary: Option A');
  });

  it('interpolates read-only MultiSelectList values as labels in selected order', () => {
    expect(substituteLabel(field('teams', 'MultiSelectList', ['C', 'A'], options)))
      .toBe('Summary: Option C, Option A');
  });

  it('uses editable MultiSelectList values and their labels instead of saved selections', () => {
    expect(substituteLabel(field('teams', 'MultiSelectList', ['C'], options), ['A', 'B']))
      .toBe('Summary: Option A, Option B');
  });

  it('formats a read-only MoneyGBP case value before substituting it into the label', () => {
    expect(substituteLabel(field('amount', 'MoneyGBP', '20055'))).toBe('Summary: £200.55');
  });

  it('formats the editable MoneyGBP value and gives it precedence over the saved case value', () => {
    expect(substituteLabel(field('amount', 'MoneyGBP', '20055'), '99999')).toBe('Summary: £999.99');
  });

  it('leaves a null MoneyGBP placeholder empty', () => {
    expect(substituteLabel(field('amount', 'MoneyGBP', null))).toBe('Summary: ');
  });

  it('formats a read-only Date case value before substituting it into the label', () => {
    expect(substituteLabel(field('hearingDate', 'Date', '2018-03-07'))).toBe('Summary: 7 Mar 2018');
  });

  it('formats the editable Date value and gives it precedence over the saved case value', () => {
    expect(substituteLabel(field('hearingDate', 'Date', '2018-03-07'), '2018-03-08'))
      .toBe('Summary: 8 Mar 2018');
  });

  it('leaves an invalid Date placeholder empty', () => {
    expect(substituteLabel(field('hearingDate', 'Date', 'bob'))).toBe('Summary: ');
  });
});
