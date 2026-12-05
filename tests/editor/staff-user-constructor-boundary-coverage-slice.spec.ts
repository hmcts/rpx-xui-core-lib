import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatInputModule } from '@angular/material/input';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseField, CaseNotifier, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFlagRefdataService, FormValidatorsService, WriteStaffUserFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseworkerService, IsCompoundPipe, JurisdictionService } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

function definition(value: { idamId: string } | null = null): CaseField {
  return Object.assign(new CaseField(), {
    id: 'AssignedStaff', label: 'Assigned staff', display_context: 'OPTIONAL', value,
    field_type: Object.assign(new FieldType(), { id: 'StaffUser', type: 'Complex', complex_fields: [
      Object.assign(new CaseField(), { id: 'idamId', display_context: 'OPTIONAL', field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' }) })
    ] })
  });
}

async function mount(options: {
  jurisdiction: { id?: string; currentCaseType?: { id?: string } } | null;
  caseworker?: unknown;
  caseView?: object | null;
}): Promise<{ fixture: ComponentFixture<WriteStaffUserFieldComponent>; component: WriteStaffUserFieldComponent; field: CaseField; staff: { getUserByIdamId: ReturnType<typeof vi.fn> } }> {
  const selectedJurisdiction = new BehaviorSubject(options.jurisdiction);
  const caseView = new BehaviorSubject(options.caseView ?? null);
  const getUserByIdamId = vi.fn(() => of(options.caseworker ?? null));
  const staff = { getUserByIdamId };
  await TestBed.configureTestingModule({
    declarations: [WriteStaffUserFieldComponent],
    imports: [CommonModule, ReactiveFormsModule, MatAutocompleteModule, MatInputModule, NoopAnimationsModule],
    providers: [IsCompoundPipe, FormValidatorsService,
      { provide: JurisdictionService, useValue: {
        getSelectedJurisdiction: () => selectedJurisdiction,
        getJudicialUserByIdamId: vi.fn(() => of(null))
      } },
      { provide: CaseworkerService, useValue: staff },
      { provide: CaseFlagRefdataService, useValue: {} },
      { provide: CaseNotifier, useValue: { caseView } }]
  }).compileComponents();
  const fixture = TestBed.createComponent(WriteStaffUserFieldComponent);
  const field = definition({ idamId: 'saved-id' });
  fixture.componentRef.setInput('caseField', field);
  fixture.componentRef.setInput('formGroup', new FormGroup({}));
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, field, staff };
}

describe('Staff-user writer constructor boundary coverage', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('keeps jurisdiction and case type unset when selected context has no case type', async () => {
    const { fixture, component } = await mount({
      jurisdiction: { id: 'J' }, caseView: null
    });
    expect(component.jurisdiction).toBeUndefined();
    expect(component.caseType).toBeUndefined();
    fixture.destroy();
  });

  it('retains the selected context when case-view details omit jurisdiction and case-type IDs', async () => {
    const { fixture, component } = await mount({
      jurisdiction: { id: 'J', currentCaseType: { id: 'T' } },
      caseView: { case_type: { jurisdiction: {}, id: undefined } }
    });
    expect(component.jurisdiction).toBe('J');
    expect(component.caseType).toBe('T');
    fixture.destroy();
  });

  it('hydrates a saved staff member without adding an absent email address', async () => {
    const { fixture, component, staff } = await mount({
      jurisdiction: { id: 'J', currentCaseType: { id: 'T' } },
      caseworker: { idamId: 'saved-id', firstName: 'Alex', lastName: 'Admin' }
    });
    expect(staff.getUserByIdamId).toHaveBeenCalledExactlyOnceWith('saved-id');
    expect(component.staffUserControl.value).toEqual({ idamId: 'saved-id', displayName: 'Alex Admin' });
    expect(component.staffUserSelected).toBe(true);
    fixture.destroy();
  });

  it('preserves the selected value when focus moves into an autocomplete option', async () => {
    const { fixture, component, field } = await mount({ jurisdiction: null });
    component.staffUserControl.setValue({ idamId: 'saved-id', displayName: 'Alex Admin' });
    component.staffUserSelected = true;

    component.onBlur({ relatedTarget: { role: 'option' } });

    expect(component.staffUserControl.value).toEqual({ idamId: 'saved-id', displayName: 'Alex Admin' });
    expect(field.value).toEqual({ idamId: 'saved-id' });
    fixture.destroy();
  });
});
