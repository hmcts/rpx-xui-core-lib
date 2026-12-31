import { CommonModule } from '@angular/common';
import { Component, Input, OnInit } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { By } from '@angular/platform-browser';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import {
  WorkbasketFiltersV22Component,
  WorkbasketFiltersV22Module
} from '@hmcts/rpx-xui-core-lib/case/workbasket-filters-v22';
import {
  WORKBASKET_ALERTS,
  WORKBASKET_FILTER_STORAGE,
  WORKBASKET_INPUT_SOURCE,
  WORKBASKET_JURISDICTION,
  WorkbasketFiltersComponent
} from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import type {
  WorkbasketApplyEvent,
  WorkbasketFilterAlerts,
  WorkbasketFilterStorage,
  WorkbasketInputSource,
  WorkbasketInput,
  WorkbasketJurisdiction,
  WorkbasketJurisdictionAnnouncer
} from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

function jurisdictions(): WorkbasketJurisdiction[] {
  return [{
    id: 'PROBATE',
    name: 'Probate',
    caseTypes: [{
      id: 'Grant',
      name: 'Grant',
      states: [{ id: 'Open', name: 'Open', order: 1 }, { id: 'Closed', name: 'Closed', order: 2 }]
    }]
  }];
}

function testProviders(queryParams: Record<string, string | string[]> = {}, storage: WorkbasketFilterStorage = {
  getLocalStorage: () => null,
  setLocalStorage: () => undefined,
  removeLocalStorage: () => undefined
}) {
  const alerts: WorkbasketFilterAlerts = {
    isPreserveAlerts: () => false,
    setPreserveAlerts: () => undefined
  };
  const jurisdiction: WorkbasketJurisdictionAnnouncer = { announceSelectedJurisdiction: () => undefined };
  const inputSource: WorkbasketInputSource = {
    getWorkbasketInputs: () => of([{
      label: 'Priority',
      order: 1,
      field: { id: 'priority', type: 'Text', value: 'Urgent' }
    }])
  };
  return [
    { provide: ActivatedRoute, useValue: { queryParams: of(queryParams), snapshot: { queryParams } } },
    { provide: WORKBASKET_INPUT_SOURCE, useValue: inputSource },
    { provide: WORKBASKET_FILTER_STORAGE, useValue: storage },
    { provide: WORKBASKET_ALERTS, useValue: alerts },
    { provide: WORKBASKET_JURISDICTION, useValue: jurisdiction }
  ];
}

@Component({
  selector: 'test-workbasket-field',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `<label [for]="workbasketInput.field.id">{{workbasketInput.label}}</label>
    <input [id]="workbasketInput.field.id" [formControl]="control">`
})
class ProjectedWorkbasketFieldComponent implements OnInit {
  @Input({ required: true }) public workbasketInput!: WorkbasketInput;
  @Input({ required: true }) public formGroup!: FormGroup;
  public control!: FormControl;

  public ngOnInit(): void {
    const fieldId = this.workbasketInput.field.id;
    if (!this.formGroup.contains(fieldId)) {
      this.formGroup.addControl(fieldId, new FormControl(this.workbasketInput.field.value));
    }
    this.control = this.formGroup.get(fieldId) as FormControl;
  }
}

@Component({
  standalone: true,
  imports: [CommonModule, ProjectedWorkbasketFieldComponent, WorkbasketFiltersV22Module],
  template: `<rpx-workbasket-filters-v22
    [jurisdictions]="jurisdictions"
    [defaults]="defaults"
    [resultsHeadingId]="resultsHeadingId"
    (onApply)="applied.push($event)"
    (onReset)="resets.push($event)"
    (validationErrors)="errors = $event">
    <ng-template let-inputs let-formGroup="formGroup" let-selected="selected" let-apply="apply">
      <span id="projected-workbasket-inputs">{{inputs.length}}:{{inputs[0]?.field?.id}}</span>
      <span id="projected-form-control">{{formGroup.get('dateFrom') ? 'date-control-present' : 'missing'}}</span>
      <span id="projected-selected-states">{{selected.caseState?.map(state => state.id).join(',')}}</span>
      <test-workbasket-field *ngFor="let input of inputs" [workbasketInput]="input" [formGroup]="formGroup"></test-workbasket-field>
      <button id="projected-apply" type="button" (click)="apply(false)">Apply projected fields</button>
    </ng-template>
  </rpx-workbasket-filters-v22>`
})
class WorkbasketFiltersV22Host {
  public jurisdictions = jurisdictions();
  public defaults = { jurisdiction_id: 'PROBATE', case_type_id: 'Grant', state_id: 'Closed' };
  public resultsHeadingId = 'case-results-heading';
  public applied: WorkbasketApplyEvent[] = [];
  public resets: boolean[] = [];
  public errors: unknown[] = [];
}

describe('V22 Workbasket Filters bridge', () => {
  it('preserves multi-state query selection and events while rendering the paired Core V22 pickers', async () => {
    const queryParams = { 'case-state': 'Open' };
    await TestBed.configureTestingModule({
      imports: [
        WorkbasketFiltersV22Host,
        RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })
      ],
      providers: testProviders(queryParams)
    }).compileComponents();

    const fixture = TestBed.createComponent(WorkbasketFiltersV22Host);
    fixture.detectChanges();

    const wrapper = fixture.debugElement.query(By.directive(WorkbasketFiltersV22Component));
    const workbasket = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent)).componentInstance as WorkbasketFiltersComponent;
    const range = fixture.nativeElement.querySelector('rpx-date-picker-range-v22') as HTMLElement;
    const pickers = Array.from(range.querySelectorAll('ccd-datetime-picker input.govuk-input')) as HTMLInputElement[];
    const rangeInstance = fixture.debugElement.query(By.css('rpx-date-picker-range-v22')).componentInstance as {
      formGroup: WorkbasketFiltersComponent['formGroup'];
      normaliseDateRange: () => void;
    };
    expect(pickers.map(input => input.id)).toEqual(['dateFrom', 'dateTo']);
    expect(pickers.map(input => input.getAttribute('aria-label'))).toEqual(['Date From', 'Date To']);
    expect(rangeInstance.formGroup).toBe(workbasket.formGroup);
    expect(fixture.nativeElement.querySelector('#projected-workbasket-inputs')?.textContent).toBe('1:priority');
    expect(fixture.nativeElement.querySelector('#projected-form-control')?.textContent).toBe('date-control-present');
    expect(fixture.nativeElement.querySelector('#projected-selected-states')?.textContent).toBe('Open');
    expect((fixture.nativeElement.querySelector('#priority') as HTMLInputElement).value).toBe('Urgent');
    const projectedField = fixture.debugElement.query(By.directive(ProjectedWorkbasketFieldComponent)).componentInstance as ProjectedWorkbasketFieldComponent;
    expect(projectedField.workbasketInput.field.id).toBe('priority');
    expect(projectedField.formGroup).toBe(workbasket.formGroup);

    const from = pickers[0];
    const to = pickers[1];
    from.value = '02/02/24';
    from.dispatchEvent(new Event('input', { bubbles: true }));
    to.value = '03/02/24';
    to.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#wb-case-state') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('#wb-case-state-Open') as HTMLInputElement).checked).toBe(true);
    expect((fixture.nativeElement.querySelector('#wb-case-state-Closed') as HTMLInputElement).checked).toBe(false);
    const normalise = vi.spyOn(rangeInstance, 'normaliseDateRange');
    const closedState = fixture.nativeElement.querySelector('#wb-case-state-Closed') as HTMLInputElement;
    closedState.checked = true;
    closedState.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#projected-apply') as HTMLButtonElement).click();
    fixture.detectChanges();

    const applied = fixture.componentInstance.applied.at(-1);
    expect(normalise).toHaveBeenCalledOnce();
    expect(applied?.selected.caseState?.map(state => state.id)).toEqual(['Open', 'Closed']);
    expect(applied?.queryParams).toEqual({ jurisdiction: 'PROBATE', 'case-type': 'Grant', 'case-state': 'Open,Closed' });
    expect(applied?.selected.formGroup?.getRawValue()).toMatchObject({
      priority: 'Urgent',
      dateFrom: '2024-02-02T00:00:00.000',
      dateTo: '2024-02-03T23:59:59.999'
    });
    expect(wrapper.componentInstance.onApply).toBeTruthy();
    (fixture.nativeElement.querySelector('.button-secondary') as HTMLButtonElement).click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.resets).toEqual([true]), { timeout: 1500 });
    expect(fixture.componentInstance.errors).toEqual([]);
    fixture.destroy();
  });

  it('keeps saved filters intact until the projected V22 date range is corrected', async () => {
    const previousUserDetails = sessionStorage.getItem('userDetails');
    sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: 'synthetic-owner' }));
    const savedQuery = JSON.stringify({ ownerHash: 'synthetic-owner',
      value: JSON.stringify({ jurisdiction: 'PROBATE', 'case-type': 'Grant', 'case-state': 'Open' }) });
    const stored = new Map([['savedQueryParams', savedQuery]]);
    const storage = {
      getLocalStorage: (key: string) => stored.get(key) ?? null,
      setLocalStorage: vi.fn((key: string, value: string) => { stored.set(key, value); }),
      removeLocalStorage: vi.fn((key: string) => { stored.delete(key); })
    };
    try {
      await TestBed.configureTestingModule({
        imports: [
          WorkbasketFiltersV22Host,
          RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })
        ],
        providers: testProviders({}, storage)
      }).compileComponents();
      const fixture = TestBed.createComponent(WorkbasketFiltersV22Host);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const host = fixture.componentInstance;
      const from = root.querySelector<HTMLInputElement>('#dateFrom')!;
      const to = root.querySelector<HTMLInputElement>('#dateTo')!;
      const apply = root.querySelector<HTMLButtonElement>('.workbasket-filters-apply')!;
      const inputDate = (input: HTMLInputElement, value: string) => {
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        fixture.detectChanges();
      };
      const initialApplies = host.applied.length;
      storage.setLocalStorage.mockClear();
      storage.removeLocalStorage.mockClear();

      inputDate(from, '16/11/26');
      inputDate(to, '01/11/26');
      apply.click();
      fixture.detectChanges();

      const message = 'Date To must be the same as or later than Date From';
      expect(host.errors).toEqual([{ id: 'dateTo', message }]);
      expect(root.querySelector('#dateTo-error')?.textContent).toContain(message);
      expect(host.applied).toHaveLength(initialApplies + 1);
      expect(storage.setLocalStorage).not.toHaveBeenCalled();
      expect(storage.removeLocalStorage).not.toHaveBeenCalled();
      expect(stored.get('savedQueryParams')).toBe(savedQuery);
      expect(stored.has('workbasket-filter-form-group-value')).toBe(false);

      inputDate(to, '16/11/26');
      apply.click();
      fixture.detectChanges();

      expect(host.errors).toEqual([]);
      expect(root.querySelector('#dateTo-error')).toBeNull();
      expect(host.applied).toHaveLength(initialApplies + 2);
      expect(host.applied.at(-1)?.selected.formGroup?.getRawValue()).toMatchObject({
        dateFrom: '2026-11-16T00:00:00.000', dateTo: '2026-11-16T23:59:59.999'
      });
      expect(storage.setLocalStorage.mock.calls.map(([key]) => key)).toEqual([
        'savedQueryParams', 'workbasket-filter-form-group-value'
      ]);
      const savedForm = JSON.parse(stored.get('workbasket-filter-form-group-value') ?? '{}');
      expect(savedForm.ownerHash).toBe('synthetic-owner');
      expect(JSON.parse(savedForm.value)).toMatchObject({
        dateFrom: '2026-11-16T00:00:00.000', dateTo: '2026-11-16T23:59:59.999'
      });
      fixture.destroy();
    } finally {
      if (previousUserDetails === null) sessionStorage.removeItem('userDetails');
      else sessionStorage.setItem('userDetails', previousUserDetails);
    }
  });
});
