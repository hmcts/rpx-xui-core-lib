import { FormControl, FormGroup } from '@angular/forms';
import type { ActivatedRoute } from '@angular/router';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';
import { DatePickerRangeComponent, WorkbasketFiltersComponent } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import type { WorkbasketApplyEvent, WorkbasketInput, WorkbasketInputSource } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { of, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const formKey = 'workbasket-filter-form-group-value';
const queryKey = 'savedQueryParams';
const ownerHash = 'owner-a';

function ownedValue(value: unknown, owner = ownerHash): string {
  return JSON.stringify({ ownerHash: owner, value: JSON.stringify(value) });
}

function setup(preservedAlerts = false) {
  const queryParams = new Subject<Record<string, string>>();
  const snapshot: { queryParams: Record<string, string> } = { queryParams: {} };
  const memory = new Map<string, string>();
  const storage = {
    getLocalStorage: (key: string) => memory.get(key) ?? null,
    setLocalStorage: (key: string, value: string) => { memory.set(key, value); },
    removeLocalStorage: (key: string) => { memory.delete(key); }
  };
  const source = { getWorkbasketInputs: vi.fn<WorkbasketInputSource['getWorkbasketInputs']>(() => of([])) };
  const jurisdiction = { announceSelectedJurisdiction: vi.fn() };
  const alerts = { isPreserveAlerts: () => preservedAlerts, setPreserveAlerts: vi.fn() };
  const component = new WorkbasketFiltersComponent(
    { queryParams, snapshot } as unknown as ActivatedRoute, source, jurisdiction, alerts, storage
  );
  component.jurisdictions = [
    {
      id: 'PROBATE', name: 'Probate', caseTypes: [
        { id: 'Grant', name: 'Grant', states: [{ id: 'Open', name: 'Open', order: 1 }] }
      ]
    },
    { id: 'CIVIL', name: 'Civil', caseTypes: [{ id: 'Claim', name: 'Claim' }, { id: 'Appeal', name: 'Appeal' }] },
    { id: 'EMPTY', name: 'Empty', caseTypes: [] }
  ];
  const applied = vi.fn<(event: WorkbasketApplyEvent) => void>();
  component.onApply.subscribe(applied);
  return { component, queryParams, snapshot, memory, source, jurisdiction, alerts, applied };
}

describe('Workbasket Filters component contracts', () => {
  let previousUserDetails: string | null;

  beforeEach(() => {
    previousUserDetails = window.sessionStorage.getItem('userDetails');
    window.sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: ownerHash }));
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    if (previousUserDetails === null) {
      window.sessionStorage.removeItem('userDetails');
    } else {
      window.sessionStorage.setItem('userDetails', previousUserDetails);
    }
  });

  it('restores stored selections and resolves saved values using a composite filter field ID', () => {
    const { component, queryParams, snapshot, memory, source, applied } = setup();
    component.defaults = { jurisdiction_id: 'PROBATE', case_type_id: 'Grant', state_id: 'Open' };
    snapshot.queryParams = { jurisdiction: 'PROBATE', 'case-type': 'Grant', 'case-state': 'Open' };
    const savedQuery = { jurisdiction: 'CIVIL', 'case-type': 'Claim' };
    const savedValues = { 'party.surname': 'Morgan' };
    memory.set(queryKey, ownedValue(savedQuery));
    memory.set(formKey, ownedValue(savedValues));
    source.getWorkbasketInputs.mockReturnValue(of([{
      order: 0, label: 'Surname', field: { id: 'party', elementPath: 'surname', metadata: true }
    }]));

    component.ngOnInit();
    queryParams.next(snapshot.queryParams);

    expect(source.getWorkbasketInputs).toHaveBeenCalledExactlyOnceWith('CIVIL', 'Claim');
    expect(component.workbasketInputs[0]?.field).toMatchObject({ id: 'party.surname', label: 'Surname', value: 'Morgan' });
    expect(component.isCaseStatesDropdownDisabled()).toBe(true);
    expect(applied).toHaveBeenCalledExactlyOnceWith({
      queryParams: savedQuery,
      selected: {
        jurisdiction: component.jurisdictions[1], caseType: component.jurisdictions[1].caseTypes[0],
        caseState: [], formGroup: savedValues, init: false, page: 1, metadataFields: ['party.surname']
      }
    });
  });

  it('falls back to an available case type and clears an unknown saved state', () => {
    const { component, queryParams, snapshot, source, applied } = setup();
    snapshot.queryParams = { jurisdiction: 'PROBATE', 'case-type': 'RetiredType', 'case-state': 'RetiredState' };

    component.ngOnInit();
    queryParams.next(snapshot.queryParams);

    expect(source.getWorkbasketInputs).toHaveBeenCalledExactlyOnceWith('PROBATE', 'Grant');
    expect(applied.mock.lastCall?.[0].queryParams).toEqual({ jurisdiction: 'PROBATE', 'case-type': 'Grant' });
    expect(component.selected.caseState).toEqual([]);
    expect(component.isCaseStatesDropdownDisabled()).toBe(false);
  });

  it('initializes safely when configured defaults have no available jurisdictions', () => {
    const { component, queryParams, source, jurisdiction, applied } = setup();
    component.defaults = { jurisdiction_id: 'PROBATE', case_type_id: 'Grant' };
    component.jurisdictions = [];

    component.ngOnInit();
    queryParams.next({});

    expect(jurisdiction.announceSelectedJurisdiction).toHaveBeenCalledExactlyOnceWith(null);
    expect(source.getWorkbasketInputs).not.toHaveBeenCalled();
    expect(component.isCaseTypesDropdownDisabled()).toBe(true);
    expect(component.isApplyButtonDisabled()).toBe(true);
    expect(applied.mock.lastCall?.[0].queryParams).toEqual({});
  });

  it('reapplies filters only when an initialized route clears its query parameters', () => {
    const { component, queryParams, snapshot, memory, source, applied } = setup();
    component.defaults = {};
    snapshot.queryParams = { jurisdiction: 'PROBATE', 'case-type': 'Grant' };
    memory.set(queryKey, ownedValue([{ jurisdiction: 'EMPTY' }]));

    component.ngOnInit();
    queryParams.next(snapshot.queryParams);
    expect(source.getWorkbasketInputs).toHaveBeenCalledExactlyOnceWith('PROBATE', 'Grant');
    expect(applied.mock.lastCall?.[0].queryParams).toEqual({ jurisdiction: 'PROBATE', 'case-type': 'Grant' });

    snapshot.queryParams = { jurisdiction: 'CIVIL', 'case-type': 'Claim' };
    queryParams.next(snapshot.queryParams);
    expect(applied).toHaveBeenCalledTimes(1);
    expect(source.getWorkbasketInputs).toHaveBeenCalledTimes(1);

    snapshot.queryParams = {};
    queryParams.next(snapshot.queryParams);
    expect(applied.mock.calls.map(([event]) => event.queryParams)).toEqual([
      { jurisdiction: 'PROBATE', 'case-type': 'Grant' }, {}
    ]);
    expect(component.isApplyButtonDisabled()).toBe(true);
  });

  it('clears dynamic filters when switching to a jurisdiction without case types', () => {
    const { component, queryParams, snapshot, memory, source } = setup();
    snapshot.queryParams = { jurisdiction: 'PROBATE', 'case-type': 'Grant' };
    component.ngOnInit();
    queryParams.next(snapshot.queryParams);
    component.formGroup = new FormGroup({ oldFilter: new FormControl('Old value') });
    memory.set(formKey, ownedValue({ oldFilter: 'Old value' }));

    component.selected.jurisdiction = component.jurisdictions[2];
    component.onJurisdictionIdChange();

    expect(source.getWorkbasketInputs).toHaveBeenCalledExactlyOnceWith('PROBATE', 'Grant');
    expect(component.isApplyButtonDisabled()).toBe(true);
    expect(component.isCaseTypesDropdownDisabled()).toBe(true);
    expect(component.selected.caseState).toEqual([]);
    expect(component.formGroup.getRawValue()).toEqual({ dateFrom: null, dateTo: null });
    expect(memory.has(formKey)).toBe(false);
  });

  it('selects the first case type in a new jurisdiction when defaults are active', () => {
    const { component, queryParams, snapshot, source, jurisdiction } = setup();
    snapshot.queryParams = { jurisdiction: 'PROBATE', 'case-type': 'Grant', 'case-state': 'Open' };
    component.ngOnInit();
    queryParams.next(snapshot.queryParams);

    component.selected.jurisdiction = component.jurisdictions[1];
    component.onJurisdictionIdChange();

    expect(source.getWorkbasketInputs.mock.calls).toEqual([['PROBATE', 'Grant'], ['CIVIL', 'Claim']]);
    expect(jurisdiction.announceSelectedJurisdiction).toHaveBeenLastCalledWith(component.jurisdictions[1]);
    expect(component.selected.caseType).toBe(component.jurisdictions[1].caseTypes[0]);
    expect(component.selected.caseState).toEqual([]);
    expect(component.isApplyButtonDisabled()).toBe(false);
    expect(component.isCaseStatesDropdownDisabled()).toBe(true);
  });

  it('waits for a manual case type selection and clears its filters on deselection', () => {
    const { component, queryParams, source } = setup();
    component.ngOnInit();
    queryParams.next({});

    component.selected.jurisdiction = component.jurisdictions[0];
    component.onJurisdictionIdChange();
    expect(component.isCaseTypesDropdownDisabled()).toBe(false);
    expect(component.isApplyButtonDisabled()).toBe(true);
    expect(source.getWorkbasketInputs).not.toHaveBeenCalled();

    component.selected.caseType = component.jurisdictions[0].caseTypes[0];
    component.onCaseTypeIdChange();
    expect(source.getWorkbasketInputs).toHaveBeenCalledExactlyOnceWith('PROBATE', 'Grant');
    expect(component.isSearchableAndWorkbasketInputsReady()).toBe(true);
    component.formGroup = new FormGroup({ oldFilter: new FormControl('Old value') });

    component.selected.caseType = null;
    component.onCaseTypeIdChange();
    expect(source.getWorkbasketInputs).toHaveBeenCalledTimes(1);
    expect(component.isApplyButtonDisabled()).toBe(true);
    expect(component.isCaseStatesDropdownDisabled()).toBe(true);
    expect(component.formGroup.getRawValue()).toEqual({ dateFrom: null, dateTo: null });
  });

  it('ignores failure from a stale request and recovers from failure in the current request', () => {
    const { component, queryParams, snapshot, source } = setup();
    snapshot.queryParams = { jurisdiction: 'PROBATE', 'case-type': 'Grant' };
    const first = new Subject<WorkbasketInput[]>();
    const second = new Subject<WorkbasketInput[]>();
    const recoveredInput = { label: 'Recovered field', order: 1, field: { id: 'newField' } };
    source.getWorkbasketInputs.mockReturnValueOnce(first).mockReturnValueOnce(second).mockReturnValueOnce(of([recoveredInput]));
    const log = vi.spyOn(StructuredLoggerService.prototype, 'error').mockImplementation(() => {});
    component.ngOnInit();
    queryParams.next(snapshot.queryParams);
    component.selected.jurisdiction = component.jurisdictions[1];
    component.onJurisdictionIdChange();

    first.error(new Error('Old request failed'));
    expect(log).not.toHaveBeenCalled();

    const currentError = new Error('Current request failed');
    second.error(currentError);
    expect(log).toHaveBeenCalledExactlyOnceWith('Workbasket input fields request will be discarded.', { error: currentError });
    expect(component.isSearchableAndWorkbasketInputsReady()).toBe(false);
    expect(component.workbasketInputs).toEqual([]);

    component.onCaseTypeIdChange();
    expect(source.getWorkbasketInputs.mock.calls).toEqual([['PROBATE', 'Grant'], ['CIVIL', 'Claim'], ['CIVIL', 'Claim']]);
    expect(component.isSearchableAndWorkbasketInputsReady()).toBe(true);
    expect(component.workbasketInputs.map(input => input.field.id)).toEqual(['newField']);
  });

  it('ignores a stale successful response after the selection changes', () => {
    const { component, queryParams, snapshot, source } = setup();
    snapshot.queryParams = { jurisdiction: 'PROBATE', 'case-type': 'Grant' };
    const staleRequest = new Subject<WorkbasketInput[]>();
    const currentRequest = new Subject<WorkbasketInput[]>();
    source.getWorkbasketInputs.mockReturnValueOnce(staleRequest).mockReturnValueOnce(currentRequest);

    component.ngOnInit();
    queryParams.next(snapshot.queryParams);
    component.selected.jurisdiction = component.jurisdictions[1];
    component.onJurisdictionIdChange();

    staleRequest.next([{ order: 1, label: 'Old filter', field: { id: 'oldFilter' } }]);
    expect(component.workbasketInputs).toEqual([]);
    expect(component.workbasketInputsReady).toBe(false);

    currentRequest.next([{ order: 1, label: 'Current filter', field: { id: 'currentFilter' } }]);
    expect(component.workbasketInputs.map(input => input.field.id)).toEqual(['currentFilter']);
    expect(component.workbasketInputsReady).toBe(true);
  });

  it('keeps an existing alert when the renderer applies filters', () => {
    const { component, queryParams, snapshot, memory, alerts, applied } = setup(true);
    snapshot.queryParams = { jurisdiction: 'PROBATE', 'case-type': 'Grant' };
    component.ngOnInit();
    queryParams.next(snapshot.queryParams);
    component.applyFromRenderer(true);

    expect(alerts.setPreserveAlerts).not.toHaveBeenCalled();
    expect(applied.mock.lastCall?.[0].selected.init).toBe(true);
    expect(memory.get(queryKey)).toBe(ownedValue({ jurisdiction: 'PROBATE', 'case-type': 'Grant' }));
  });

  it('normalizes selected date bounds before applying Workbasket filters', () => {
    const { component, memory, applied } = setup();
    const dateRange = new DatePickerRangeComponent();
    dateRange.formGroup = component.formGroup;
    component.datePickerRange = dateRange;
    component.formGroup.get('dateFrom')?.setValue('2026-11-01');
    component.formGroup.get('dateTo')?.setValue('2026-11-16');

    component.apply(true);

    expect(component.formGroup.getRawValue()).toEqual({
      dateFrom: '2026-11-01T00:00:00.000',
      dateTo: '2026-11-16T23:59:59.999'
    });
    expect(applied.mock.lastCall?.[0].selected.formGroup).toBe(component.formGroup);
    expect(JSON.parse(JSON.parse(memory.get(formKey) ?? '{}').value)).toEqual(component.formGroup.getRawValue());
  });

  it('emits invalid range errors and applies without persisting the filters', () => {
    const { component, memory, applied } = setup();
    component.ngOnInit();
    const dateRange = new DatePickerRangeComponent();
    dateRange.formGroup = component.formGroup;
    component.datePickerRange = dateRange;
    component.formGroup.get('dateFrom')?.setValue('2026-11-16');
    component.formGroup.get('dateTo')?.setValue('2026-11-01');
    const emitted: unknown[] = [];
    dateRange.validationErrors.subscribe(errors => component.onDateRangeValidationErrors(errors));
    component.validationErrors.subscribe(errors => emitted.push(errors));

    component.apply(true);

    expect(emitted.at(-1)).toEqual([{
      id: 'dateTo', message: DatePickerRangeComponent.DATE_RANGE_ERROR_MESSAGE
    }]);
    expect(emitted).toHaveLength(1);
    expect(applied).toHaveBeenCalledOnce();
    expect(memory.has(formKey)).toBe(false);
    expect(memory.has(queryKey)).toBe(false);

    window.sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: 'owner-b' }));
    const nextForm = ownedValue({ dateFrom: '2026-12-01' }, 'owner-b');
    memory.set(formKey, nextForm);
    component.apply(true);

    expect(component.formGroup.getRawValue()).toEqual({ dateFrom: null, dateTo: null });
    expect(dateRange.dateRangeErrors).toEqual([]);
    expect(emitted.at(-1)).toEqual([]);
    expect(applied).toHaveBeenCalledOnce();
    expect(memory.get(formKey)).toBe(nextForm);
    expect(memory.has(queryKey)).toBe(false);
    component.ngOnDestroy();
  });

  it('preserves date controls while clearing case-type-specific filters', () => {
    const { component, queryParams, snapshot, source } = setup();
    snapshot.queryParams = { jurisdiction: 'PROBATE', 'case-type': 'Grant' };
    component.ngOnInit();
    queryParams.next(snapshot.queryParams);
    component.formGroup = new FormGroup({
      dateFrom: new FormControl('2026-11-01'),
      dateTo: new FormControl('2026-11-16'),
      dynamicField: new FormControl('value')
    });
    component.selected.jurisdiction = component.jurisdictions[1];
    component.selected.caseType = component.jurisdictions[1].caseTypes[0];

    component.onCaseTypeIdChange();

    expect(source.getWorkbasketInputs).toHaveBeenCalledWith('CIVIL', 'Claim');
    expect(component.formGroup.getRawValue()).toEqual({ dateFrom: '2026-11-01', dateTo: '2026-11-16' });
  });

  it('retains active controls when the region is unchanged or the form has no region control', () => {
    const { component, memory } = setup();
    component.formGroup = new FormGroup({ regionList: new FormControl('North'), regionFilter: new FormControl('Current filter') });
    memory.set(formKey, ownedValue({ regionList: 'North', regionFilter: 'Old filter' }));

    component.updateFormGroupFilters();
    expect(component.formGroup.getRawValue()).toEqual({ regionList: 'North', regionFilter: 'Current filter' });

    component.formGroup = new FormGroup({ regionFilter: new FormControl('Independent filter') });
    component.updateFormGroupFilters();
    expect(component.formGroup.getRawValue()).toEqual({ regionFilter: 'Independent filter' });
  });

  it('does not restore or retain workbasket criteria owned by another user', () => {
    const { component, queryParams, snapshot, memory } = setup();
    memory.set(queryKey, ownedValue({ jurisdiction: 'CIVIL', 'case-type': 'Claim' }));
    memory.set(formKey, ownedValue({ 'party.surname': 'Morgan' }));
    window.sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: 'owner-b' }));
    snapshot.queryParams = {};

    component.ngOnInit();
    queryParams.next(snapshot.queryParams);

    expect(snapshot.queryParams).toEqual({});
    expect(component.selected.formGroup).toBeNull();
    expect(memory.has(queryKey)).toBe(false);
    expect(memory.has(formKey)).toBe(false);
  });

  it('rejects a whitespace-only owner even when the stored hash matches it', () => {
    const { component, queryParams, memory, applied } = setup();
    const blankOwner = '  ';
    window.sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: blankOwner }));
    memory.set(queryKey, ownedValue({ jurisdiction: 'CIVIL', 'case-type': 'Claim' }, blankOwner));
    memory.set(formKey, ownedValue({ 'party.surname': 'Morgan' }, blankOwner));

    component.ngOnInit();
    queryParams.next({});

    expect(applied.mock.lastCall?.[0].queryParams).toEqual({});
    expect(component.selected.formGroup).toBeNull();
    component.apply(true);
    expect(memory.has(queryKey)).toBe(false);
    expect(memory.has(formKey)).toBe(false);
  });

  it('rejects malformed saved criteria for the current owner without discarding a valid query', () => {
    const savedQuery = { jurisdiction: 'CIVIL', 'case-type': 'Claim' };
    for (const invalidForm of [['stale'], 'stale']) {
      const { component, queryParams, memory, applied } = setup();
      memory.set(queryKey, ownedValue(savedQuery));
      memory.set(formKey, ownedValue(invalidForm));

      component.ngOnInit();
      queryParams.next({});

      expect(applied.mock.lastCall?.[0].queryParams).toEqual(savedQuery);
      expect(component.selected.formGroup).toBeNull();
      component.ngOnDestroy();
    }
  });

  it('clears mounted criteria when the session owner changes without overwriting the new owner', () => {
    const { component, queryParams, snapshot, memory, applied } = setup();
    memory.set(queryKey, ownedValue({ jurisdiction: 'CIVIL', 'case-type': 'Claim' }));
    memory.set(formKey, ownedValue({ dateFrom: '2026-01-22' }));
    component.ngOnInit();
    queryParams.next({});
    expect(component.formGroup.get('dateFrom')?.value).toBe('2026-01-22');
    expect(snapshot.queryParams).toEqual({});

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const reset = vi.fn();
      component.onReset.subscribe(reset);
      component.reset();
      window.sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: 'owner-b' }));
      const nextForm = ownedValue({ dateFrom: '2026-03-05' }, 'owner-b');
      memory.set(formKey, nextForm);
      component.apply(true);
      vi.advanceTimersByTime(500);

      expect(applied).toHaveBeenCalledOnce();
      expect(reset).not.toHaveBeenCalled();
      expect(memory.get(formKey)).toBe(nextForm);
      expect(component.formGroup.getRawValue()).toEqual({ dateFrom: null, dateTo: null });
      expect(component.selected.jurisdiction).toBeNull();
      expect(component.selected.formGroup).toBeNull();

      // The timer itself can be the first observer of the changed session.
      component.reset();
      window.sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: 'owner-c' }));
      const nextQuery = ownedValue({ jurisdiction: 'CIVIL', 'case-type': 'Appeal' }, 'owner-c');
      memory.set(queryKey, nextQuery);
      vi.advanceTimersByTime(500);
      expect(memory.get(queryKey)).toBe(nextQuery);
      expect(applied).toHaveBeenCalledOnce();
      expect(reset).not.toHaveBeenCalled();

      component.reset();
      component.ngOnDestroy();
      vi.advanceTimersByTime(500);
      expect(applied).toHaveBeenCalledOnce();
      expect(reset).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('discards unowned legacy values and skips persistence when the owner is unknown', () => {
    const { component, queryParams, snapshot, memory } = setup();
    memory.set(queryKey, JSON.stringify({ jurisdiction: 'CIVIL', 'case-type': 'Claim' }));
    memory.set(formKey, JSON.stringify({ 'party.surname': 'Morgan' }));
    window.sessionStorage.setItem('userDetails', JSON.stringify({ id: 'user-without-owner-hash' }));
    snapshot.queryParams = {};

    component.ngOnInit();
    queryParams.next(snapshot.queryParams);
    component.apply(true);

    expect(snapshot.queryParams).toEqual({});
    expect(component.selected.formGroup).toBe(component.formGroup);
    expect(component.formGroup.getRawValue()).toEqual({ dateFrom: null, dateTo: null });
    expect(memory.has(queryKey)).toBe(false);
    expect(memory.has(formKey)).toBe(false);
  });
});
