import { Component } from '@angular/core';
import { AbstractControl, FormGroup } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FieldReadModule } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { BehaviorSubject, of } from 'rxjs';

const FIELD_ID = 'ReadOnlyFieldId';
const VALUES = ['P', 'PA', 'J'];
const OPTIONS = [
  { label: 'Pierre', code: 'P', order: 1 },
  { label: 'Paul', code: 'PA', order: 2 },
  { label: 'Jacques', code: 'J', order: 3 }
];

function multiSelectField(value: unknown): CaseField {
  const field = new CaseField();
  field.id = FIELD_ID;
  field.label = 'X';
  field.field_type = {
    id: 'MultiSelectList',
    type: 'MultiSelectList',
    fixed_list_items: OPTIONS
  } as CaseField['field_type'];
  field.value = value;
  return field;
}

@Component({
  standalone: false,
  template: '<ccd-read-multi-select-list-field [caseField]="caseField" [formGroup]="formGroup"></ccd-read-multi-select-list-field>'
})
class MultiSelectListReadHost {
  caseField = multiSelectField(VALUES);
  formGroup?: FormGroup;
}

const fixtures: ComponentFixture<MultiSelectListReadHost>[] = [];

async function mount(value: unknown, formGroup?: FormGroup) {
  await TestBed.configureTestingModule({
    imports: [FieldReadModule],
    declarations: [MultiSelectListReadHost],
    providers: [{
      provide: RpxTranslationService,
      useValue: {
        language$: new BehaviorSubject('en'),
        language: 'en',
        getTranslation$: (phrase: string) => of(phrase)
      }
    }]
  }).compileComponents();

  const fixture = TestBed.createComponent(MultiSelectListReadHost);
  fixtures.push(fixture);
  fixture.componentInstance.caseField = multiSelectField(value);
  fixture.componentInstance.formGroup = formGroup;
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

function table(fixture: ComponentFixture<MultiSelectListReadHost>): HTMLTableElement | null {
  return fixture.nativeElement.querySelector('table.multi-select-list-field-table');
}

function componentHost(fixture: ComponentFixture<MultiSelectListReadHost>): HTMLElement | null {
  return fixture.nativeElement.querySelector('ccd-read-multi-select-list-field');
}

describe('Toolkit MultiSelectList readonly renderer parity', () => {
  afterEach(() => {
    for (const fixture of fixtures.splice(0)) {
      fixture.destroy();
      fixture.nativeElement.remove();
    }
    TestBed.resetTestingModule();
  });

  it('ReadMultiSelectListFieldComponent renders values in one row and cell per value', async () => {
    const fixture = await mount(VALUES);
    const renderedTable = table(fixture);
    expect(renderedTable).not.toBeNull();
    const rows = Array.from(renderedTable!.querySelectorAll('tbody > tr'));
    expect(rows).toHaveLength(VALUES.length);
    expect(rows.map(row => row.querySelectorAll('td').length)).toEqual([1, 1, 1]);
    expect(rows.map(row => row.querySelector('td')?.textContent?.trim())).toEqual(OPTIONS.map(option => option.label));
  });

  it('ReadMultiSelectListFieldComponent renders nothing for undefined value', async () => {
    const host = componentHost(await mount(undefined));
    expect(host).not.toBeNull();
    expect(host?.children).toHaveLength(0);
  });

  it('ReadMultiSelectListFieldComponent renders nothing for null value', async () => {
    const host = componentHost(await mount(null));
    expect(host).not.toBeNull();
    expect(host?.children).toHaveLength(0);
  });

  it('ReadMultiSelectListFieldComponent renders nothing for an empty array', async () => {
    const host = componentHost(await mount([]));
    expect(host).not.toBeNull();
    expect(host?.children).toHaveLength(0);
  });

  it('ReadMultiSelectListFieldComponent registers the readonly selection array in the form group', async () => {
    const selection = [...VALUES];
    const formGroup = new FormGroup<Record<string, AbstractControl>>({});
    await mount(selection, formGroup);
    expect(formGroup.get(FIELD_ID)).not.toBeNull();
    expect(formGroup.get(FIELD_ID)?.value).toBe(selection);
  });
});
