import { CommonModule } from '@angular/common';
import { Pipe, type PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { WriteFixedListFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;

@Pipe({ name: 'ccdFieldLabel', standalone: false })
class FieldLabelStubPipe implements PipeTransform {
  transform(value: CaseField): string { return value.label ?? ''; }
}

@Pipe({ name: 'ccdFirstError', standalone: false })
class FirstErrorStubPipe implements PipeTransform {
  transform(value: unknown): string { return String(value ?? ''); }
}

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStubPipe implements PipeTransform {
  transform(value: string): string { return value; }
}

const ITEMS = [
  { code: 'M', label: 'Male', order: 1 },
  { code: 'F', label: 'Female', order: 2 },
  { code: 'O', label: 'Other', order: 3 }
];

function field(): CaseField {
  return Object.assign(new CaseField(), {
    id: 'gender',
    label: 'Gender',
    display_context: 'MANDATORY',
    value: null,
    field_type: Object.assign(new FieldType(), {
      id: 'Gender',
      type: 'FixedList',
      fixed_list_items: ITEMS
    })
  });
}

async function render(fixture: ComponentFixture<WriteFixedListFieldComponent>): Promise<void> {
  fixture.changeDetectorRef.markForCheck();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

afterEach(() => TestBed.resetTestingModule());

describe('FixedList writer migration contract', () => {
  it('renders ordered labels and reflects null then programmatic code selection in the select', async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [WriteFixedListFieldComponent, FieldLabelStubPipe, FirstErrorStubPipe, TranslateStubPipe]
    }).compileComponents();

    const fixture = TestBed.createComponent(WriteFixedListFieldComponent);
    const component = fixture.componentInstance;
    const caseField = field();
    const form = new FormGroup<Record<string, FormControl<string | null>>>({ safe: new FormControl('retained') });
    component.caseField = caseField;
    component.formGroup = form;
    component.idPrefix = 'person_';
    await render(fixture);

    const element = fixture.nativeElement as HTMLElement;
    const select = element.querySelector<HTMLSelectElement>('#person_gender')!;
    expect(Array.from(select.options, option => option.textContent)).toEqual([
      '--Select a value--', 'Male', 'Female', 'Other'
    ]);
    expect(form.get('gender')).toBe(component.fixedListFormControl);
    expect(component.fixedListFormControl.value).toBeNull();
    expect(select.selectedIndex).toBe(0);

    component.fixedListFormControl.setValue('M');
    await render(fixture);

    expect(select.selectedOptions[0].textContent).toBe('Male');
    expect(component.fixedListFormControl.value).toBe('M');
    expect(form.get('gender')?.value).toBe('M');
    expect(form.controls['safe'].value).toBe('retained');
    fixture.destroy();
  });
});
