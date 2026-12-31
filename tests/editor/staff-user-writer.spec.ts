import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatInputModule } from '@angular/material/input';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { BehaviorSubject, firstValueFrom, Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseField, CaseNotifier, FieldType, WizardPage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFlagRefdataService, FormValidatorsService, WriteStaffUserFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseworkerService, FieldTypeSanitiser, FormValueService, IsCompoundPipe, JurisdictionService, StaffUser } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { PageValidationService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/page-validation.service';

export const registered = true;

function definition(id = 'AssignedStaff', parameter = '#ARGUMENT(CATEGORY-ADMIN,CATEGORY-JUDICIAL)', value: { idamId: string } | null = null) {
  return Object.assign(new CaseField(), { id, label: 'Assigned staff', display_context: 'OPTIONAL',
    display_context_parameter: parameter, value,
    field_type: Object.assign(new FieldType(), { id: 'StaffUser', type: 'Complex', complex_fields: [
      Object.assign(new CaseField(), { id: 'idamId', display_context: 'OPTIONAL', field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' }) })
    ] }) });
}

function references() {
  const context = new BehaviorSubject({ id: 'CIVIL', currentCaseType: { id: 'CIVIL-CASE' } });
  const caseView = new Subject<{ case_type: { id?: string; jurisdiction: { id?: string } } }>();
  const staff = {
    searchStaffUsers: vi.fn<(services: string[], term: string, roles: string[]) => Observable<StaffUser[]>>(() => of([])),
    getUserByIdamId: vi.fn<(id: string) => Observable<{ idamId: string; firstName: string; lastName: string; email?: string } | null>>(() => of(null))
  };
  const judicial = {
    getSelectedJurisdiction: () => context,
    searchJudicialUsers: vi.fn<(term: string, service: string) => Observable<{ idamId: string; fullName: string; emailId?: string }[]>>(() => of([])),
    getJudicialUserByIdamId: vi.fn<(id: string) => Observable<{ idamId: string; fullName?: string; knownAs?: string; emailId?: string } | null>>(() => of(null))
  };
  const refdata = {
    getHmctsServiceDetailsByCaseType: vi.fn<(type: string) => Observable<{ service_code: string; ccd_service_name: string }[]>>(() => of([{ service_code: 'AAA', ccd_service_name: 'Civil Service' }])),
    getHmctsServiceDetailsByServiceName: vi.fn<(name: string) => Observable<{ service_code: string; ccd_service_name: string }[]>>(() => of([{ service_code: 'FALLBACK', ccd_service_name: 'Fallback Service' }]))
  };
  return { context, caseView, staff, judicial, refdata };
}

async function mount(field = definition(), refs = references(), parent?: FormGroup) {
  await TestBed.configureTestingModule({
    declarations: [WriteStaffUserFieldComponent],
    imports: [CommonModule, ReactiveFormsModule, MatAutocompleteModule, MatInputModule, NoopAnimationsModule],
    providers: [IsCompoundPipe, FormValidatorsService,
      { provide: JurisdictionService, useValue: refs.judicial },
      { provide: CaseworkerService, useValue: refs.staff },
      { provide: CaseFlagRefdataService, useValue: refs.refdata },
      { provide: CaseNotifier, useValue: { caseView: refs.caseView.asObservable() } }]
  }).compileComponents();
  const fixture = TestBed.createComponent(WriteStaffUserFieldComponent);
  const form = new FormGroup<Record<string, AbstractControl>>({ Sibling: new FormControl('preserve sibling') });
  fixture.componentRef.setInput('caseField', field);
  fixture.componentRef.setInput('formGroup', form);
  if (parent) fixture.componentRef.setInput('parent', parent);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, form, field, refs };
}

function payload(form: FormGroup, fields: CaseField[]) {
  const service = new FormValueService(new FieldTypeSanitiser());
  const data = service.sanitise(form.getRawValue());
  service.clearNonCaseFields(data, [...fields, Object.assign(new CaseField(), { id: 'Sibling' })]);
  return data;
}

async function type(fixture: ComponentFixture<WriteStaffUserFieldComponent>, value: string) {
  const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
  input.focus();
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  fixture.detectChanges();
  await expect.poll(() => fixture.componentInstance.searchTerm).toBe(value);
  fixture.detectChanges();
  await fixture.whenStable();
  return input;
}

describe('Staff-user writer ownership and reference journeys', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('registers the real auxiliary control without changing the saved identity or sibling payload', async () => {
    const { component, field, form } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)', { idamId: 'saved-id' }));
    expect(form.get('AssignedStaff_staffUserControl')).toBe(component.staffUserControl);
    expect(form.get('AssignedStaff.idamId')?.value).toBe('saved-id');
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'saved-id' }, Sibling: 'preserve sibling' });
  });

  it('reports unselected nested StaffUser text through its containing Complex form group', async () => {
    const parent = new FormGroup({});
    const field = definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)');
    const { component, form } = await mount(field, references(), parent);
    form.setControl('Parent', parent);
    const parentField = Object.assign(new CaseField(), {
      id: 'Parent', label: 'Parent', display_context: 'OPTIONAL',
      field_type: { id: 'Complex', type: 'Complex', complex_fields: [field] }
    });
    const page = Object.assign(new WizardPage(), { case_fields: [parentField] });
    const validation = new PageValidationService({
      isReadOnly: () => false, isOptional: () => true, isMandatory: () => false
    } as unknown as ConstructorParameters<typeof PageValidationService>[0]);
    vi.spyOn(validation, 'isHidden').mockReturnValue(false);

    component.staffUserControl.setValue('Unmatched search text');

    expect(validation.getInvalidFields(page, new FormGroup({ data: form })).map(invalidField => invalidField.id))
      .toEqual(['Parent']);
    expect(parent.get('AssignedStaff_staffUserControl')?.invalid).toBe(true);
    expect(form.get('AssignedStaff_staffUserControl')).toBeNull();
    expect(payload(form, [parentField])).toEqual({ Parent: { AssignedStaff: { idamId: null } }, Sibling: 'preserve sibling' });
  });

  it('combines configured staff and judicial results using the first occurrence of each identity', async () => {
    const refs = references();
    refs.staff.searchStaffUsers.mockReturnValue(of([
      { idamId: 'same', displayName: 'Staff first', emailId: 'first@example.invalid' },
      { idamId: 'staff-only', displayName: 'Staff only' }
    ]));
    refs.judicial.searchJudicialUsers.mockReturnValue(of([
      { idamId: 'same', fullName: 'Judicial duplicate' }, { idamId: 'judge-only', fullName: 'Judge only' }
    ]));
    const { component, form, field } = await mount(definition(), refs);
    expect(await firstValueFrom(component.filterStaffUsers('alex'))).toEqual([
      { idamId: 'same', displayName: 'Staff first', emailId: 'first@example.invalid' },
      { idamId: 'staff-only', displayName: 'Staff only' }, { idamId: 'judge-only', displayName: 'Judge only' }
    ]);
    expect(refs.staff.searchStaffUsers).toHaveBeenCalledWith(['Civil Service'], 'alex', ['ADMIN']);
    expect(refs.judicial.searchJudicialUsers).toHaveBeenCalledWith('alex', 'AAA');
    expect(refs.refdata.getHmctsServiceDetailsByCaseType).toHaveBeenCalledWith('CIVIL');
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: null }, Sibling: 'preserve sibling' });
  });

  it('uses the real Material choice to replace the submitted identity while preserving sibling values', async () => {
    const refs = references();
    const saved = new Subject<{ idamId: string; firstName: string; lastName: string }>();
    refs.staff.getUserByIdamId.mockReturnValue(saved);
    refs.staff.searchStaffUsers.mockReturnValue(of([
      { idamId: 'first-id', displayName: 'First person' }, { idamId: 'second-id', displayName: 'Second person' }
    ]));
    const { fixture, component, form, field } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)', { idamId: 'saved-id' }), refs);
    expect(saved.observed).toBe(true);
    await type(fixture, 'person');
    expect(saved.observed).toBe(false);
    const option = Array.from(document.querySelectorAll<HTMLElement>('mat-option')).find(item => item.textContent.includes('First person'))!;
    expect(option).toBeDefined();
    option.click();
    fixture.detectChanges();
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'first-id' }, Sibling: 'preserve sibling' });
    const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    input.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    fixture.detectChanges();
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'first-id' }, Sibling: 'preserve sibling' });
    await type(fixture, 'person again');
    const firstAgain = Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
      .find(item => item.textContent.includes('First person'))!;
    expect(firstAgain).toBeDefined();
    expect(firstAgain.getAttribute('aria-selected')).toBe('false');
    const second = Array.from(document.querySelectorAll<HTMLElement>('mat-option')).find(item => item.textContent.includes('Second person'))!;
    expect(second).toBeDefined();
    second.click();
    saved.next({ idamId: 'saved-id', firstName: 'Saved', lastName: 'person' });
    fixture.detectChanges();
    expect(component.staffUserControl.value.idamId).toBe('second-id');
    expect((fixture.nativeElement as HTMLElement).querySelector('input')?.value).toBe('Second person');
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'second-id' }, Sibling: 'preserve sibling' });
  });

  it('clears a selected identity when later text is not selected from the autocomplete', async () => {
    const refs = references();
    refs.staff.searchStaffUsers.mockReturnValue(of([{ idamId: 'selected-id', displayName: 'Selected person' }]));
    const { fixture, component, form, field } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)'), refs);
    await type(fixture, 'selected');
    const option = Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
      .find(item => item.textContent.includes('Selected person'))!;
    option.click();
    fixture.detectChanges();
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'selected-id' }, Sibling: 'preserve sibling' });

    await type(fixture, 'unmatched replacement');
    expect(component.staffUserSelected).toBe(false);
    expect(component.staffUserControl.hasError('required')).toBe(true);
    const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(component.staffUserSelected).toBe(false);
    expect(component.staffUserControl.valid).toBe(true);
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: null }, Sibling: 'preserve sibling' });
  });

  it('retains the legacy direct selection event and ignores a later deselection notification', async () => {
    const refs = references();
    const fallback = new Subject<{ idamId: string; knownAs: string }>();
    refs.judicial.getJudicialUserByIdamId.mockReturnValue(fallback);
    const { component, form, field } = await mount(
      definition('AssignedStaff', '#ARGUMENT(CATEGORY-JUDICIAL)', { idamId: 'saved-id' }), refs);
    component.onSelectionChange({ source: { selected: false, value: { idamId: 'deselected-id' } } });
    expect(fallback.observed).toBe(true);
    component.onSelectionChange({ source: { value: { idamId: 'legacy-id' } } });
    expect(fallback.observed).toBe(false);
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'legacy-id' }, Sibling: 'preserve sibling' });
    component.onSelectionChange({ source: { selected: false, value: { idamId: 'deselected-id' } } });
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'legacy-id' }, Sibling: 'preserve sibling' });
  });

  it('clears persisted StaffUser values on blur when the control has no value', async () => {
    const { component, field, form } = await mount(
      definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)', { idamId: 'saved-id' }));
    expect(component.complexGroup.get('idamId')?.value).toBe('saved-id');

    component.staffUserControl.setValue(null);
    expect(field.value).toEqual({ idamId: 'saved-id' });
    expect(component.complexGroup.get('idamId')?.value).toBe('saved-id');
    component.onBlur({ relatedTarget: null });

    expect(field.value).toBeNull();
    expect(component.complexGroup.get('idamId')?.value).toBeNull();
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: null }, Sibling: 'preserve sibling' });
  });

  it('uses the context field configuration and service-name fallback after a case-type lookup fails', async () => {
    const refs = references();
    refs.refdata.getHmctsServiceDetailsByCaseType.mockReturnValue(throwError(() => new Error('synthetic case-type lookup failure')));
    refs.judicial.searchJudicialUsers.mockReturnValue(of([{ idamId: 'judge-id', fullName: 'Fallback judge' }]));
    const { component, form, field } = await mount(definition('AssignedStaff', ''), refs);
    component.caseFields = [definition('StaffUser', '#ARGUMENT(CATEGORY-JUDICIAL)')];
    refs.caseView.next({ case_type: { id: 'TRIBUNAL-CASE', jurisdiction: { id: 'TRIBUNAL' } } });
    expect(await firstValueFrom(component.filterStaffUsers('judge'))).toEqual([{ idamId: 'judge-id', displayName: 'Fallback judge' }]);
    expect(refs.refdata.getHmctsServiceDetailsByCaseType).toHaveBeenCalledWith('TRIBUNAL');
    expect(refs.refdata.getHmctsServiceDetailsByServiceName).toHaveBeenCalledWith('TRIBUNAL');
    expect(refs.judicial.searchJudicialUsers).toHaveBeenCalledWith('judge', 'FALLBACK');
    expect(refs.staff.searchStaffUsers).not.toHaveBeenCalled();
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: null }, Sibling: 'preserve sibling' });
  });

  it('uses selected jurisdiction context until an open case is announced', async () => {
    const refs = references();
    refs.context.next({ id: 'FALLBACK', currentCaseType: { id: 'FALLBACK-TEST' } });
    const { component } = await mount(definition(), refs);

    expect(component.jurisdiction).toBe('FALLBACK');
    expect(component.caseType).toBe('FALLBACK-TEST');

    refs.caseView.next({ case_type: { id: 'OPEN-TEST', jurisdiction: { id: 'OPEN' } } });

    expect(component.jurisdiction).toBe('OPEN');
    expect(component.caseType).toBe('OPEN-TEST');
  });

  it('resolves the base case type and uses the first matching service detail', async () => {
    const refs = references();
    refs.refdata.getHmctsServiceDetailsByCaseType.mockReturnValue(of([
      { service_code: 'FIRST', ccd_service_name: 'First service' },
      { service_code: 'SECOND', ccd_service_name: 'Second service' }
    ]));
    const { component } = await mount(definition(), refs);
    component.caseType = 'CIVIL-CASE';

    await firstValueFrom(component.filterStaffUsers('alex'));

    expect(refs.refdata.getHmctsServiceDetailsByCaseType).toHaveBeenCalledWith('CIVIL');
    expect(refs.staff.searchStaffUsers).toHaveBeenCalledWith(['First service'], 'alex', ['ADMIN']);
    expect(refs.judicial.searchJudicialUsers).toHaveBeenCalledWith('alex', 'FIRST');
  });

  it('rejects an invalid role configuration without requesting reference data or clearing saved form values', async () => {
    const { component, refs, field, form } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-NOT-A-ROLE)', { idamId: 'saved-id' }));
    expect(await firstValueFrom(component.filterStaffUsers('alex'))).toEqual([]);
    expect(component.invalidSearchTerm).toBe(true);
    expect(refs.refdata.getHmctsServiceDetailsByCaseType).not.toHaveBeenCalled();
    expect(refs.staff.searchStaffUsers).not.toHaveBeenCalled();
    expect(refs.judicial.searchJudicialUsers).not.toHaveBeenCalled();
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'saved-id' }, Sibling: 'preserve sibling' });
  });

  it('hydrates a saved staff identity for display while keeping the submitted id and sibling unchanged', async () => {
    const refs = references();
    refs.staff.getUserByIdamId.mockReturnValue(of({ idamId: 'staff-id', firstName: 'Alex', lastName: 'Admin', email: 'alex@example.invalid' }));
    const { fixture, component, form, field } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)', { idamId: 'staff-id' }), refs);
    expect((fixture.nativeElement as HTMLElement).querySelector('input')?.value).toBe('Alex Admin');
    expect(component.staffUserControl.value).toEqual({ idamId: 'staff-id', displayName: 'Alex Admin', emailId: 'alex@example.invalid' });
    expect(component.staffUserSelected).toBe(true);
    expect(refs.judicial.getJudicialUserByIdamId).not.toHaveBeenCalled();
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'staff-id' }, Sibling: 'preserve sibling' });
  });

  it('does not look up an identity when the saved idamId is empty', async () => {
    const refs = references();
    const { refs: mountedRefs } = await mount(
      definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)', { idamId: '' }), refs);

    expect(mountedRefs.staff.getUserByIdamId).not.toHaveBeenCalled();
    expect(mountedRefs.judicial.getJudicialUserByIdamId).not.toHaveBeenCalled();
  });

  it('falls back to judicial hydration when the caseworker lookup returns no user', async () => {
    const refs = references();
    refs.staff.getUserByIdamId.mockReturnValue(of(null));
    refs.judicial.getJudicialUserByIdamId.mockReturnValue(of({
      idamId: 'judge-id', fullName: 'Judge Example', emailId: 'judge@example.invalid'
    }));
    const { fixture, component, form, field } = await mount(
      definition('AssignedStaff', '#ARGUMENT(CATEGORY-JUDICIAL)', { idamId: 'judge-id' }), refs);

    expect(refs.staff.getUserByIdamId).toHaveBeenCalledWith('judge-id');
    expect(refs.judicial.getJudicialUserByIdamId).toHaveBeenCalledWith('judge-id');
    expect(component.staffUserControl.value).toEqual({
      idamId: 'judge-id', displayName: 'Judge Example', emailId: 'judge@example.invalid'
    });
    expect((fixture.nativeElement as HTMLElement).querySelector('input')?.value).toBe('Judge Example');
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'judge-id' }, Sibling: 'preserve sibling' });
  });

  it('recovers failed staff hydration through the judicial known-as name without changing its persisted identity', async () => {
    const refs = references();
    refs.staff.getUserByIdamId.mockReturnValue(throwError(() => new Error('synthetic staff hydration failure')));
    refs.judicial.getJudicialUserByIdamId.mockReturnValue(of({ idamId: 'judge-id', fullName: '', knownAs: 'Judge Known As' }));
    const { fixture, component, form, field } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-JUDICIAL)', { idamId: 'judge-id' }), refs);
    expect((fixture.nativeElement as HTMLElement).querySelector('input')?.value).toBe('Judge Known As');
    expect(component.staffUserControl.value).toEqual({ idamId: 'judge-id', displayName: 'Judge Known As' });
    expect(refs.judicial.getJudicialUserByIdamId).toHaveBeenCalledWith('judge-id');
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'judge-id' }, Sibling: 'preserve sibling' });
  });

  it('keeps the inherited more-than-two-character search boundary and exposes an empty-result state', async () => {
    const { fixture, component, refs, form, field } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)'));
    component.staffUserControl.setValue('ab');
    // Observe one complete existing debounce interval: two characters intentionally do not request data.
    await new Promise(resolve => setTimeout(resolve, 330));
    expect(refs.staff.searchStaffUsers).not.toHaveBeenCalled();
    await type(fixture, 'abc');
    await expect.poll(() => component.noResults).toBe(true);
    fixture.detectChanges();
    expect(component.invalidSearchTerm).toBe(false);
    expect(document.querySelector('mat-option')?.textContent).toContain('No results found');
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: null }, Sibling: 'preserve sibling' });
  });

  it('waits 300ms after a qualifying StaffUser query before searching', async () => {
    const { fixture, component, refs } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)'));
    vi.useFakeTimers();
    try {
      component.staffUserControl.setValue('alex');

      await vi.advanceTimersByTimeAsync(299);
      expect(refs.staff.searchStaffUsers).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1);
      expect(refs.staff.searchStaffUsers).toHaveBeenCalledExactlyOnceWith(['Civil Service'], 'alex', ['ADMIN']);
    } finally {
      vi.useRealTimers();
      fixture.destroy();
    }
  });

  it('shows a failed-search state and accepts a later real Material selection without clearing siblings', async () => {
    const refs = references();
    refs.staff.searchStaffUsers.mockReturnValueOnce(throwError(() => new Error('synthetic search failure')))
      .mockReturnValue(of([{ idamId: 'recovered-id', displayName: 'Recovered person' }]));
    const { fixture, component, form, field } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)'), refs);
    await type(fixture, 'missing');
    await expect.poll(() => component.invalidSearchTerm).toBe(true);
    fixture.detectChanges();
    expect(component.noResults).toBe(false);
    expect(document.querySelector('mat-option')?.textContent).toContain('Invalid search term');
    await type(fixture, 'recovered');
    await expect.poll(() => component.showAutocomplete).toBe(true);
    fixture.detectChanges();
    expect(component.invalidSearchTerm).toBe(false);
    const option = Array.from(document.querySelectorAll<HTMLElement>('mat-option')).find(item => item.textContent.includes('Recovered person'))!;
    expect(option).toBeDefined();
    option.click();
    fixture.detectChanges();
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'recovered-id' }, Sibling: 'preserve sibling' });
  });

  it('shows an invalid search state when the judicial source fails', async () => {
    const refs = references();
    refs.judicial.searchJudicialUsers.mockReturnValue(throwError(() => new Error('synthetic judicial search failure')));
    const { component } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-JUDICIAL)'), refs);

    expect(await firstValueFrom(component.filterStaffUsers('judge'))).toEqual([]);
    expect(refs.judicial.searchJudicialUsers).toHaveBeenCalledWith('judge', 'AAA');
    expect(component.invalidSearchTerm).toBe(true);
    expect(component.noResults).toBe(false);
  });

  it('ignores StaffUser object values emitted by the search control', async () => {
    const { component, refs } = await mount();

    vi.useFakeTimers();
    try {
      component.staffUserControl.setValue({ idamId: 'selected-id', displayName: 'Selected person' });
      await vi.advanceTimersByTimeAsync(350);

      expect(refs.staff.searchStaffUsers).not.toHaveBeenCalled();
      expect(refs.judicial.searchJudicialUsers).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels an older search before accepting the newer selected identity', async () => {
    const refs = references(), older = new Subject<StaffUser[]>(), newer = new Subject<StaffUser[]>();
    refs.staff.searchStaffUsers.mockImplementation((_services, term) => term === 'older' ? older : newer);
    const { fixture, form, field } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)'), refs);
    await type(fixture, 'older');
    expect(older.observed).toBe(true);
    await type(fixture, 'newer');
    expect(older.observed).toBe(false);
    expect(newer.observed).toBe(true);
    newer.next([{ idamId: 'newer-id', displayName: 'Newest person' }]);
    newer.complete();
    fixture.detectChanges();
    const option = Array.from(document.querySelectorAll<HTMLElement>('mat-option')).find(item => item.textContent.includes('Newest person'))!;
    expect(option).toBeDefined();
    option.click();
    fixture.detectChanges();
    older.next([{ idamId: 'stale-id', displayName: 'Obsolete person' }]);
    older.complete();
    fixture.detectChanges();
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'newer-id' }, Sibling: 'preserve sibling' });
    expect((fixture.nativeElement as HTMLElement).querySelector('input')?.value).toBe('Newest person');
  });

  it('unsubscribes pending template searches and context streams on destroy while keeping parent form values', async () => {
    const refs = references(), pending = new Subject<StaffUser[]>();
    refs.staff.searchStaffUsers.mockReturnValue(pending);
    const { fixture, component, form, field } = await mount(definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)', { idamId: 'saved-id' }), refs);
    await type(fixture, 'pending');
    expect(pending.observed).toBe(true);
    fixture.destroy();
    expect(pending.observed).toBe(false);
    refs.context.next({ id: 'OTHER', currentCaseType: { id: 'OTHER-CASE' } });
    refs.caseView.next({ case_type: { id: 'STALE-CASE', jurisdiction: { id: 'STALE' } } });
    pending.next([{ idamId: 'late-id', displayName: 'Late person' }]);
    expect(component.jurisdiction).toBe('CIVIL');
    expect(component.caseType).toBe('CIVIL-CASE');
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: 'saved-id' }, Sibling: 'preserve sibling' });
  });

  it('marks a missing mandatory value invalid and clears unmatched text on blur without clearing its sibling', async () => {
    const field = definition('AssignedStaff', '#ARGUMENT(CATEGORY-ADMIN)');
    field.display_context = 'MANDATORY';
    const { fixture, component, form } = await mount(field);
    expect(component.staffUserControl.hasError('required')).toBe(true);
    expect(component.complexGroup.get('idamId')?.validator).toBeNull();
    const input = await type(fixture, 'unmatched');
    input.dispatchEvent(new FocusEvent('blur'));
    fixture.detectChanges();
    expect(component.staffUserControl.value).toBeNull();
    expect(component.staffUserControl.hasError('required')).toBe(true);
    expect(field.value).toBeNull();
    expect(payload(form, [field])).toEqual({ AssignedStaff: { idamId: null }, Sibling: 'preserve sibling' });
  });

  it('does not require an empty optional StaffUser value', async () => {
    const { component, field } = await mount();

    expect(field.display_context).toBe('OPTIONAL');
    expect(component.staffUserControl.value).toBeNull();
    expect(component.staffUserControl.hasError('required')).toBe(false);
    expect(component.staffUserControl.valid).toBe(true);
  });

  it('returns the display name for a user and undefined when the user is absent', async () => {
    const { component } = await mount();

    expect(component.displayStaffUser({ idamId: 'staff-id', displayName: 'Alex Admin' })).toBe('Alex Admin');
    expect(component.displayStaffUser(undefined)).toBeUndefined();
  });
});
