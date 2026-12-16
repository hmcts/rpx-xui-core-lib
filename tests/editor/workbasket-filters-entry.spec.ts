import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { By } from '@angular/platform-browser';
import { CaseStateMultiSelectComponent, WorkbasketFiltersComponent, WorkbasketFiltersModule, WORKBASKET_ALERTS, WORKBASKET_FILTER_STORAGE, WORKBASKET_INPUT_SOURCE, WORKBASKET_JURISDICTION } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import type { WorkbasketFilterAlerts, WorkbasketFilterStorage, WorkbasketInput, WorkbasketInputSource, WorkbasketJurisdictionAnnouncer } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { Observable, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

const workbasketInput = {
  label: 'Case reference',
  order: 1,
  metadata: true,
  field: { id: 'caseReference', label: 'Case reference', metadata: true, field_type: { id: 'Text', type: 'Text' }, value: '' }
};

function jurisdictions() {
  return [
    { id: 'PROBATE', name: 'Probate', caseTypes: [{ id: 'Grant', name: 'Grant', states: [
      { id: 'Open', name: 'Open', order: 1 }, { id: 'Closed', name: 'Closed', order: 2 }
    ] }] },
    { id: 'DIVORCE', name: 'Divorce', caseTypes: [{ id: 'Divorce', name: 'Divorce', states: [
      { id: 'Issued', name: 'Issued', order: 1 }, { id: 'Closed', name: 'Closed', order: 2 }
    ] }] }
  ];
}

function testProviders(source: WorkbasketInputSource, queryParams: Record<string, string | string[]> = {}, storage: WorkbasketFilterStorage = {
  getLocalStorage: () => null,
  setLocalStorage: () => undefined,
  removeLocalStorage: () => undefined
}) {
  const alerts: WorkbasketFilterAlerts = { isPreserveAlerts: () => false, setPreserveAlerts: () => undefined };
  const jurisdiction: WorkbasketJurisdictionAnnouncer = { announceSelectedJurisdiction: () => undefined };
  return [
    { provide: ActivatedRoute, useValue: { queryParams: of(queryParams), snapshot: { queryParams } } },
    { provide: WORKBASKET_INPUT_SOURCE, useValue: source },
    { provide: WORKBASKET_FILTER_STORAGE, useValue: storage },
    { provide: WORKBASKET_ALERTS, useValue: alerts },
    { provide: WORKBASKET_JURISDICTION, useValue: jurisdiction }
  ];
}

@Component({
  standalone: true,
  imports: [WorkbasketFiltersModule],
  template: `
    <rpx-workbasket-filters
      [jurisdictions]="jurisdictions"
      [defaults]="defaults"
      (onApply)="applied.push($event)"
      (onReset)="resets.push($event)">
      <ng-template let-inputs>
        <section id="dynamic-inputs" [attr.data-count]="inputs.length">
          <label for="dynamic-case-reference">{{inputs[0]?.label}}</label>
          <span id="dynamic-case-reference"></span>
        </section>
      </ng-template>
    </rpx-workbasket-filters>`
})
class WorkbasketFiltersHost {
  public jurisdictions = jurisdictions();
  public defaults = { jurisdiction_id: 'PROBATE', case_type_id: 'Grant', state_id: 'Open' };
  public applied: unknown[] = [];
  public resets: unknown[] = [];
}

describe('selective Workbasket Filters entry', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('orders dynamic filter inputs numerically and leaves unordered fields stable at the end', async () => {
    const input = (label: string, order?: number): WorkbasketInput => ({
      ...workbasketInput,
      label,
      order,
      field: { ...workbasketInput.field, id: label }
    });
    const source: WorkbasketInputSource = {
      getWorkbasketInputs: vi.fn(() => of([
        input('Unordered first'), input('Second', 2), input('Zero', 0), input('First', 1), input('Unordered second')
      ]))
    };
    TestBed.configureTestingModule({
      imports: [WorkbasketFiltersHost, RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
      providers: testProviders(source)
    });
    const fixture = TestBed.createComponent(WorkbasketFiltersHost);
    fixture.detectChanges();
    const component = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;

    expect(component.workbasketInputs.map(item => item.label)).toEqual([
      'Zero', 'First', 'Second', 'Unordered first', 'Unordered second'
    ]);
  });

  it('clears selected filters when reset is used without configured defaults', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const source: WorkbasketInputSource = { getWorkbasketInputs: vi.fn(() => of([])) };
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      imports: [WorkbasketFiltersHost, RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
      providers: testProviders(source)
    });
    const fixture = TestBed.createComponent(WorkbasketFiltersHost);
    fixture.componentInstance.defaults = undefined;
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const component = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;
    component.selected.jurisdiction = host.jurisdictions[0];
    component.selected.caseType = host.jurisdictions[0].caseTypes[0];
    component.selected.caseState = [host.jurisdictions[0].caseTypes[0].states[0]];
    component.selected.page = 4;

    component.reset();
    vi.runAllTimers();

    expect(host.resets).toEqual([true]);
    expect(host.applied.at(-1)).toMatchObject({
      selected: { jurisdiction: null, caseType: null, caseState: [], page: 1 },
      queryParams: {}
    });
    expect(component.workbasketDefaults).toBe(false);
  });

  it('resets the state filter to Any when the URL still supplies a case state', async () => {
    const routeParams = { jurisdiction: 'DIVORCE', 'case-type': 'Divorce', 'case-state': 'Closed' };
    const source: WorkbasketInputSource = { getWorkbasketInputs: () => of([]) };
    TestBed.configureTestingModule({
      imports: [WorkbasketFiltersHost, RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
      providers: testProviders(source, routeParams)
    });
    const fixture = TestBed.createComponent(WorkbasketFiltersHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.componentInstance;
    const view = page.elementLocator(fixture.nativeElement);
    const state = view.getByRole('button', { name: 'State', exact: true });

    await expect.element(state).toHaveTextContent('Closed');
    expect(host.applied.at(-1)).toHaveProperty('queryParams', routeParams);

    await view.getByRole('button', { name: 'Reset filter', exact: true }).click();
    await vi.waitFor(() => expect(host.resets).toEqual([true]));

    const reset = host.applied.at(-1);
    expect(reset).toHaveProperty('queryParams', { jurisdiction: 'DIVORCE', 'case-type': 'Divorce' });
    expect(reset).toHaveProperty('selected.caseState', []);
    await expect.element(state).toHaveTextContent('Any');
  });

  it('renders host-provided fields and preserves the filter apply contract', async () => {
    const storage = new Map<string, string>();
    const source: WorkbasketInputSource = { getWorkbasketInputs: vi.fn(() => of([{ ...workbasketInput, field: { ...workbasketInput.field } }])) };
    const storagePort: WorkbasketFilterStorage = {
      getLocalStorage: key => storage.get(key) ?? null,
      setLocalStorage: (key, value) => { storage.set(key, value); },
      removeLocalStorage: key => { storage.delete(key); }
    };
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    TestBed.configureTestingModule({
      imports: [WorkbasketFiltersHost, RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
      providers: testProviders(source, {}, storagePort)
    });
    const fixture = TestBed.createComponent(WorkbasketFiltersHost);
    fixture.componentInstance.defaults.state_id = null;
    fixture.detectChanges();

    const host = fixture.componentInstance;
    const component = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;
    expect(fixture.nativeElement.querySelector('#dynamic-inputs')?.getAttribute('data-count')).toBe('1');
    expect(fixture.nativeElement.querySelector('label[for="wb-jurisdiction"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('label[for="wb-case-type"]')).not.toBeNull();
    expect(source.getWorkbasketInputs).toHaveBeenCalledWith('PROBATE', 'Grant');

    const stateTrigger = fixture.nativeElement.querySelector('#wb-case-state') as HTMLButtonElement;
    expect(stateTrigger.textContent).toContain('Any');
    expect(stateTrigger.getAttribute('aria-expanded')).toBe('false');
    stateTrigger.click();
    fixture.detectChanges();
    expect(stateTrigger.getAttribute('aria-expanded')).toBe('true');
    const actions = fixture.nativeElement.querySelector('.case-state-multi-select__actions') as HTMLFieldSetElement;
    expect(actions.querySelector('legend')?.textContent).toContain('State selection actions');
    expect(actions.getAttribute('role')).toBeNull();

    const selectAll = fixture.nativeElement.querySelector('#wb-case-state-select-all') as HTMLButtonElement;
    const unselectAll = fixture.nativeElement.querySelector('#wb-case-state-unselect-all') as HTMLButtonElement;
    expect(selectAll.disabled).toBe(false);
    expect(unselectAll.disabled).toBe(true);
    const openLabel = fixture.nativeElement.querySelector('label[for="wb-case-state-Open"]') as HTMLLabelElement;
    const closedLabel = fixture.nativeElement.querySelector('label[for="wb-case-state-Closed"]') as HTMLLabelElement;
    openLabel.click();
    fixture.detectChanges();
    closedLabel.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#wb-case-state-options')).not.toBeNull();
    expect(component.selected.caseState?.map(state => state.id)).toEqual(['Open', 'Closed']);
    expect(stateTrigger.textContent).toContain('2 selected');
    expect(selectAll.disabled).toBe(true);
    expect(unselectAll.disabled).toBe(false);

    openLabel.click();
    fixture.detectChanges();
    expect(component.selected.caseState?.map(state => state.id)).toEqual(['Closed']);
    openLabel.click();
    fixture.detectChanges();
    expect(component.selected.caseState?.map(state => state.id)).toEqual(['Closed', 'Open']);

    stateTrigger.focus();
    openLabel.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    stateTrigger.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#wb-case-state-options')).not.toBeNull();
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));

    stateTrigger.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#wb-case-state-options')).toBeNull();
    stateTrigger.click();
    fixture.detectChanges();

    unselectAll.click();
    fixture.detectChanges();
    expect(component.selected.caseState).toEqual([]);
    expect(stateTrigger.textContent).toContain('Any');
    selectAll.click();
    fixture.detectChanges();
    expect(component.selected.caseState?.map(state => state.id)).toEqual(['Open', 'Closed']);

    fixture.nativeElement.querySelector('h2').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#wb-case-state-options')).toBeNull();
    stateTrigger.click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#wb-case-state-options')).toBeNull();
    expect(document.activeElement).toBe(stateTrigger);

    host.applied.length = 0;
    fixture.nativeElement.querySelector('.workbasket-filters-apply').click();
    fixture.detectChanges();
    expect(host.applied).toHaveLength(1);
    expect(host.applied[0]).toMatchObject({
      selected: { jurisdiction: host.jurisdictions[0], caseType: host.jurisdictions[0].caseTypes[0], caseState: host.jurisdictions[0].caseTypes[0].states, metadataFields: ['caseReference'] },
      queryParams: { jurisdiction: 'PROBATE', 'case-type': 'Grant', 'case-state': 'Open,Closed' }
    });
    expect(component.formGroup).toBeInstanceOf(FormGroup);

    const availableStates = host.jurisdictions[0].caseTypes[0].states;
    fixture.destroy();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
      declarations: [CaseStateMultiSelectComponent]
    });
    const disabledFixture = TestBed.createComponent(CaseStateMultiSelectComponent);
    disabledFixture.componentInstance.states = availableStates;
    disabledFixture.detectChanges();
    disabledFixture.componentRef.setInput('disabled', true);
    disabledFixture.detectChanges();
    expect(disabledFixture.nativeElement.querySelector('#wb-case-state-options')).toBeNull();
    expect((disabledFixture.nativeElement.querySelector('#wb-case-state-select-all') as HTMLButtonElement).disabled).toBe(true);
    expect((disabledFixture.nativeElement.querySelector('#wb-case-state-unselect-all') as HTMLButtonElement).disabled).toBe(true);
    const disabledTrigger = disabledFixture.nativeElement.querySelector('#wb-case-state') as HTMLButtonElement;
    expect(disabledTrigger.disabled).toBe(true);
    disabledTrigger.click();
    disabledFixture.detectChanges();
    expect(disabledFixture.componentInstance.isOpen).toBe(false);
  });

  it('persists current filters without stale or judicial-user-only values', async () => {
    const previousUserDetails = window.sessionStorage.getItem('userDetails');
    window.sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: 'synthetic-owner' }));
    try {
      const source: WorkbasketInputSource = { getWorkbasketInputs: vi.fn(() => of([])) };
      const stored = new Map<string, string>([
        ['workbasket-filter-form-group-value', JSON.stringify({ ownerHash: 'synthetic-owner', value: JSON.stringify({ regionList: 'North', previousFilter: 'old', emptyFilter: null }) })]
      ]);
      const storage: WorkbasketFilterStorage = {
        getLocalStorage: key => stored.get(key) ?? null,
        setLocalStorage: (key, value) => { stored.set(key, value); },
        removeLocalStorage: key => { stored.delete(key); }
      };
      vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
      TestBed.configureTestingModule({
        imports: [WorkbasketFiltersHost, RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
        providers: testProviders(source, {}, storage)
      });
      const fixture = TestBed.createComponent(WorkbasketFiltersHost);
      fixture.detectChanges();
      const component = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;
      component.formGroup = new FormGroup({
        regionList: new FormControl('South'),
        previousFilter: new FormControl('old'),
        emptyFilter: new FormControl(null),
        assigned_judicialUserControl: new FormControl('private identity')
      });

      component.apply(true);

      expect(component.formGroup.get('previousFilter')?.value).toBeNull();
      expect(component.formGroup.get('assigned_judicialUserControl')?.value).toBe('private identity');
      const storedFilters = JSON.parse(stored.get('workbasket-filter-form-group-value') ?? '{}');
      expect(storedFilters.ownerHash).toBe('synthetic-owner');
      expect(JSON.parse(storedFilters.value)).toEqual({
        regionList: 'South', previousFilter: null, emptyFilter: null
      });
      const storedQuery = JSON.parse(stored.get('savedQueryParams') ?? '{}');
      expect(storedQuery.ownerHash).toBe('synthetic-owner');
      expect(JSON.parse(storedQuery.value)).toEqual({
        jurisdiction: 'PROBATE', 'case-type': 'Grant', 'case-state': 'Open'
      });
      expect(fixture.componentInstance.applied.at(-1)).toMatchObject({
        queryParams: { jurisdiction: 'PROBATE', 'case-type': 'Grant', 'case-state': 'Open' }
      });
    } finally {
      if (previousUserDetails === null) window.sessionStorage.removeItem('userDetails');
      else window.sessionStorage.setItem('userDetails', previousUserDetails);
    }
  });

  it('uses URL query values ahead of configured defaults', async () => {
    const routeParams: Record<string, string | string[]> = { jurisdiction: 'DIVORCE', 'case-type': 'Divorce', 'case-state': ['Issued', 'Closed'] };
    const source: WorkbasketInputSource = { getWorkbasketInputs: vi.fn(() => of([])) };
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      imports: [WorkbasketFiltersHost, RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
      providers: testProviders(source, routeParams)
    });
    const fixture = TestBed.createComponent(WorkbasketFiltersHost);
    fixture.detectChanges();
    const component = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;

    expect(component.selected.jurisdiction?.id).toBe('DIVORCE');
    expect(component.selected.caseType?.id).toBe('Divorce');
    expect(component.selected.caseState?.map(state => state.id)).toEqual(['Issued', 'Closed']);
  });

  it('falls back to route query values when saved query JSON is malformed', async () => {
    const routeParams: Record<string, string | string[]> = { jurisdiction: 'DIVORCE', 'case-type': 'Divorce', 'case-state': 'Issued,Closed' };
    const source: WorkbasketInputSource = { getWorkbasketInputs: vi.fn(() => of([])) };
    const storage: WorkbasketFilterStorage = {
      getLocalStorage: key => key === 'savedQueryParams' ? '{' : null,
      setLocalStorage: () => undefined,
      removeLocalStorage: () => undefined
    };
    TestBed.configureTestingModule({
      imports: [WorkbasketFiltersHost, RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
      providers: testProviders(source, routeParams, storage)
    });
    const fixture = TestBed.createComponent(WorkbasketFiltersHost);
    fixture.detectChanges();
    const component = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;

    expect(component.selected.jurisdiction?.id).toBe('DIVORCE');
    expect(component.selected.caseType?.id).toBe('Divorce');
    expect(component.selected.caseState?.map(state => state.id)).toEqual(['Issued', 'Closed']);
  });

  it('keeps dynamic field defaults when stored form JSON is malformed', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const source: WorkbasketInputSource = {
      getWorkbasketInputs: vi.fn(() => of([{ ...workbasketInput, field: { ...workbasketInput.field } }]))
    };
    const storage: WorkbasketFilterStorage = {
      getLocalStorage: key => key === 'workbasket-filter-form-group-value' ? '{' : null,
      setLocalStorage: () => undefined,
      removeLocalStorage: () => undefined
    };
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      imports: [WorkbasketFiltersHost, RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
      providers: testProviders(source, {}, storage)
    });
    const fixture = TestBed.createComponent(WorkbasketFiltersHost);
    fixture.detectChanges();
    vi.runAllTimers();
    const component = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;

    expect(component.workbasketInputs[0].field.value).toBe('');
  });

  it('ignores saved dynamic fields that are absent from the current form schema', async () => {
    const source: WorkbasketInputSource = { getWorkbasketInputs: vi.fn(() => of([])) };
    const storage: WorkbasketFilterStorage = {
      getLocalStorage: key => key === 'workbasket-filter-form-group-value'
        ? JSON.stringify({ regionList: 'previous', removedField: 'saved value' })
        : null,
      setLocalStorage: () => undefined,
      removeLocalStorage: () => undefined
    };
    TestBed.configureTestingModule({
      imports: [WorkbasketFiltersHost, RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
      providers: testProviders(source, {}, storage)
    });
    const fixture = TestBed.createComponent(WorkbasketFiltersHost);
    fixture.detectChanges();
    const component = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;
    component.formGroup = new FormGroup({ regionList: new FormControl('current') });

    component.updateFormGroupFilters();

    expect(component.formGroup.get('regionList')?.value).toBe('current');
  });

  it('ignores a late field response after the selection changes', async () => {
    const pending = [new Subject<WorkbasketInput[]>(), new Subject<WorkbasketInput[]>(), new Subject<WorkbasketInput[]>()];
    let requestIndex = 0;
    const source: WorkbasketInputSource = { getWorkbasketInputs: vi.fn(() => pending[requestIndex++] as Subject<WorkbasketInput[]>) };
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      imports: [WorkbasketFiltersHost, RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
      providers: testProviders(source)
    });
    const fixture = TestBed.createComponent(WorkbasketFiltersHost);
    fixture.detectChanges();
    const component = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;
    component.selected.caseType = { id: 'Divorce', name: 'Divorce', states: [] };
    component.onCaseTypeIdChange();
    pending[1].next([{ ...workbasketInput, label: 'Latest response', field: { ...workbasketInput.field } }]);
    pending[1].complete();
    pending[0].next([{ ...workbasketInput, label: 'Stale response', field: { ...workbasketInput.field } }]);
    pending[0].complete();
    fixture.detectChanges(false);

    expect(component.workbasketInputs[0].label).toBe('Latest response');

    component.selected.caseType = { id: 'Grant', name: 'Grant', states: [] };
    component.onCaseTypeIdChange();
    component.selected.jurisdiction = null;
    component.onJurisdictionIdChange();
    pending[2].next([{ ...workbasketInput, label: 'Response after deselection', field: { ...workbasketInput.field } }]);
    pending[2].complete();
    expect(component.workbasketInputs).toEqual([]);
    expect(Object.keys(component.formGroup.controls)).toEqual(['dateFrom', 'dateTo']);
  });

  it('stops route and input subscriptions when destroyed', () => {
    const routeParams = new Subject<Record<string, string>>();
    const pendingInputs = new Subject<WorkbasketInput[]>();
    const requestTeardown = vi.fn();
    const routeSnapshot = { queryParams: { jurisdiction: 'PROBATE', 'case-type': 'Grant' } };
    const source: WorkbasketInputSource = {
      getWorkbasketInputs: vi.fn(() => new Observable<WorkbasketInput[]>(subscriber => {
        const subscription = pendingInputs.subscribe(subscriber);
        return () => {
          requestTeardown();
          subscription.unsubscribe();
        };
      }))
    };

    TestBed.configureTestingModule({
      imports: [WorkbasketFiltersHost, RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })],
      providers: [
        ...testProviders(source),
        { provide: ActivatedRoute, useValue: { queryParams: routeParams, snapshot: routeSnapshot } }
      ]
    });
    const fixture = TestBed.createComponent(WorkbasketFiltersHost);
    fixture.detectChanges();
    routeParams.next({});
    expect(source.getWorkbasketInputs).toHaveBeenCalledExactlyOnceWith('PROBATE', 'Grant');

    fixture.destroy();

    expect(requestTeardown).toHaveBeenCalledOnce();
    routeParams.next({});
    expect(source.getWorkbasketInputs).toHaveBeenCalledOnce();
  });
});
