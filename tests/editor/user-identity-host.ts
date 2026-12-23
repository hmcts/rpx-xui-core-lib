import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatInputModule } from '@angular/material/input';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CaseField, CaseNotifier, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFlagRefdataService, FormValidatorsService, WriteStaffUserFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseworkerService, FieldTypeSanitiser, FormValueService, IsCompoundPipe, JurisdictionService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { BehaviorSubject, of, throwError } from 'rxjs';

let fixture: ReturnType<typeof TestBed.createComponent<WriteStaffUserFieldComponent>>;

export async function createStaffUserIdentityHost(): Promise<void> {
  TestBed.resetTestingModule();
  const field = Object.assign(new CaseField(), {
    id: 'AssignedStaff', label: 'Assigned staff', display_context: 'OPTIONAL',
    display_context_parameter: '#ARGUMENT(CATEGORY-ADMIN)', value: null,
    field_type: Object.assign(new FieldType(), { id: 'StaffUser', type: 'Complex', complex_fields: [
      Object.assign(new CaseField(), { id: 'idamId', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' } })
    ] })
  });
  const caseView = new BehaviorSubject(null);
  const jurisdiction = {
    getSelectedJurisdiction: () => new BehaviorSubject({ id: 'CIVIL', currentCaseType: { id: 'CIVIL-CASE' } }),
    searchJudicialUsers: () => of([]),
    getJudicialUserByIdamId: () => of(null)
  };
  const caseworker = {
    searchStaffUsers: (_services: string[], term: string) => {
      if (term === 'Nobody') return of([]);
      if (term === 'failure') return throwError(() => new Error('synthetic staff search failure'));
      if (term === 'Alex') return of([{ idamId: 'judge-user', displayName: 'Alex Judge', emailId: 'alex.judge@example.test' }]);
      return of([{ idamId: 'selected-id', displayName: 'Selected person' }]);
    },
    getUserByIdamId: () => of(null)
  };

  await TestBed.configureTestingModule({
    declarations: [WriteStaffUserFieldComponent],
    imports: [CommonModule, ReactiveFormsModule, MatAutocompleteModule, MatInputModule, NoopAnimationsModule],
    providers: [IsCompoundPipe, FormValidatorsService,
      { provide: JurisdictionService, useValue: jurisdiction },
      { provide: CaseworkerService, useValue: caseworker },
      { provide: CaseFlagRefdataService, useValue: {
        getHmctsServiceDetailsByCaseType: () => of([{ service_code: 'AAA', ccd_service_name: 'Civil Service' }]),
        getHmctsServiceDetailsByServiceName: () => of([{ service_code: 'AAA', ccd_service_name: 'Civil Service' }])
      } },
      { provide: CaseNotifier, useValue: { caseView: caseView.asObservable() } }]
  }).compileComponents();

  fixture = TestBed.createComponent(WriteStaffUserFieldComponent);
  fixture.componentRef.setInput('caseField', field);
  fixture.componentRef.setInput('formGroup', new FormGroup({ Sibling: new FormControl('preserve sibling') }));
  fixture.detectChanges();
  document.body.appendChild(fixture.nativeElement);

  Object.assign(globalThis, {
    readStaffUserIdentityState: () => {
      const form = fixture.componentInstance.formGroup;
      const service = new FormValueService(new FieldTypeSanitiser());
      const data = service.sanitise(form.getRawValue());
      service.clearNonCaseFields(data, [field, Object.assign(new CaseField(), { id: 'Sibling' })]);
      return { selected: fixture.componentInstance.staffUserSelected, valid: form.valid, value: data };
    }
  });
}
