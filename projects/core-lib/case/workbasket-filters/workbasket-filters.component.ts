import { Component, ContentChild, EventEmitter, Inject, Input, OnDestroy, OnInit, Output, TemplateRef, ViewChild } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { ActivatedRoute, ActivatedRouteSnapshot } from '@angular/router';
import { Subscription } from 'rxjs';
import { take } from 'rxjs/operators';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';
import { safeJsonParse } from '@hmcts/rpx-xui-core-lib/util/json';
import {
  WORKBASKET_ALERTS,
  WORKBASKET_FILTER_STORAGE,
  WORKBASKET_INPUT_SOURCE,
  WORKBASKET_JURISDICTION,
  WorkbasketApplyEvent,
  WorkbasketCaseState,
  WorkbasketCaseType,
  WorkbasketDefaults,
  WorkbasketFilterRendererContext,
  WorkbasketInput,
  WorkbasketJurisdiction,
  WorkbasketSelectedFilters
} from './workbasket-filter.contracts';
import type { WorkbasketFilterValidationError } from './workbasket-filter.contracts';
import { DatePickerRangeComponent } from './date-picker-range.component';

const FORM_GROUP_VAL_LOC_STORAGE = 'workbasket-filter-form-group-value';
const SAVED_QUERY_PARAM_LOC_STORAGE = 'savedQueryParams';
const REGION_LIST_AND_FRC_FILTER = 'regionList';

function compareOrder(a: { order?: number }, b: { order?: number }): number {
  const aOrdered = a.order === 0 || a.order;
  const bOrdered = b.order === 0 || b.order;
  if (!aOrdered) return !bOrdered ? 0 : 1;
  if (!bOrdered) return -1;
  return a.order - b.order;
}

@Component({
  selector: 'rpx-workbasket-filters',
  templateUrl: './workbasket-filters.component.html',
  styleUrls: ['./workbasket-filters.component.scss'],
  standalone: false
})
export class WorkbasketFiltersComponent implements OnDestroy, OnInit {
  public static readonly PARAM_JURISDICTION = 'jurisdiction';
  public static readonly PARAM_CASE_TYPE = 'case-type';
  public static readonly PARAM_CASE_STATE = 'case-state';
  private readonly logger = new StructuredLoggerService();

  @ContentChild(TemplateRef)
  public fieldRenderer?: TemplateRef<WorkbasketFilterRendererContext>;

  private inputRequestId = 0;
  private filterOwner: string | undefined | null = null;
  private resetTimer?: ReturnType<typeof setTimeout>;
  private routeQuerySubscription?: Subscription;
  private workbasketInputSubscription?: Subscription;
  public readonly applyFromRenderer = (init: boolean | null): void => this.apply(init);

  @ViewChild(DatePickerRangeComponent)
  public datePickerRange?: DatePickerRangeComponent;

  @ContentChild('workbasketDateRange')
  private readonly projectedDatePickerRange?: DatePickerRangeComponent;

  private get activeDatePickerRange(): DatePickerRangeComponent | undefined {
    return this.projectedDatePickerRange ?? this.datePickerRange;
  }

  @Input()
  public jurisdictions: WorkbasketJurisdiction[];

  @Input()
  public defaults?: WorkbasketDefaults;

  @Input()
  public resultsHeadingId?: string | null;

  @Output()
  public onApply: EventEmitter<WorkbasketApplyEvent> = new EventEmitter();

  @Output()
  public onReset: EventEmitter<boolean> = new EventEmitter();

  @Output()
  public validationErrors: EventEmitter<WorkbasketFilterValidationError[]> = new EventEmitter();

  public workbasketInputs: WorkbasketInput[] = [];
  public workbasketInputsReady: boolean;

  public workbasketDefaults: boolean;

  public selected: WorkbasketSelectedFilters = {};

  public formGroup: FormGroup = this.createFormGroup();

  public selectedJurisdictionCaseTypes?: WorkbasketCaseType[] | null;
  public selectedCaseTypeStates?: WorkbasketCaseState[] | null;

  public initialised = false;

  constructor(
    private readonly route: ActivatedRoute,
    @Inject(WORKBASKET_INPUT_SOURCE) private readonly workbasketInputFilterService: import('./workbasket-filter.contracts').WorkbasketInputSource,
    @Inject(WORKBASKET_JURISDICTION) private readonly jurisdictionService: import('./workbasket-filter.contracts').WorkbasketJurisdictionAnnouncer,
    @Inject(WORKBASKET_ALERTS) private readonly alertService: import('./workbasket-filter.contracts').WorkbasketFilterAlerts,
    @Inject(WORKBASKET_FILTER_STORAGE) private readonly windowService: import('./workbasket-filter.contracts').WorkbasketFilterStorage) {
  }

  public scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private getDefaultJurisdiction(): WorkbasketJurisdiction | null | undefined {
    if (!this.jurisdictions || this.jurisdictions.length === 0) {
      return null;
    }
    return this.defaults.jurisdiction_id
      ? this.jurisdictions.find(j => this.defaults.jurisdiction_id === j.id)
      : this.jurisdictions[0];
  }
  private getDefaultCaseType(): WorkbasketCaseType | null | undefined {
    return this.defaults.case_type_id
      ? this.getDefaultJurisdiction()?.caseTypes.find(ct => this.defaults.case_type_id === ct.id)
      : this.getDefaultJurisdiction()?.caseTypes[0];
  }

  public ngOnInit(): void {
    this.filterOwner = this.getFilterOwnerHash();
    this.selected = {
      jurisdiction: null,
      caseType: null,
      formGroup: null,
      caseState: [],
      page: 1,
      metadataFields: []
    };
    // EXUI-3162 - do not use defaults unless present
    if (this.defaults) {
      const j = this.getDefaultJurisdiction();
      const ct = this.getDefaultCaseType();
      if (j) j.currentCaseType = ct;
      this.selected.jurisdiction = j ? j : null;
      this.selected.caseType = ct ? ct : null;
    }
    this.jurisdictionService.announceSelectedJurisdiction(this.selected.jurisdiction);
    this.routeQuerySubscription = this.route.queryParams.subscribe(params => {
      if (!this.initialised || !params || !Object.keys(params).length) {
        this.initFilters(false);
        this.initialised = true;
      }
    });
  }

  public ngOnDestroy(): void {
    this.cancelPendingReset();
    this.routeQuerySubscription?.unsubscribe();
    this.workbasketInputSubscription?.unsubscribe();
    this.inputRequestId += 1;
  }

  private discardChangedOwnerFilters(): boolean {
    const owner = this.getFilterOwnerHash();
    if (this.filterOwner === null || this.filterOwner === owner) return false;

    // A mounted filter must never submit one user's criteria under another user's session.
    this.cancelPendingReset();
    this.filterOwner = owner;
    this.clearWorkbasketInputs();
    this.formGroup.reset();
    this.selected = { jurisdiction: null, caseType: null, caseState: [], formGroup: null, metadataFields: [], page: 1 };
    this.selectedJurisdictionCaseTypes = null;
    this.selectedCaseTypeStates = null;
    this.workbasketDefaults = false;
    // Resetting the controls alone leaves the picker's and host's validation messages stale.
    this.activeDatePickerRange?.validateDateRange();
    this.jurisdictionService.announceSelectedJurisdiction(null);
    return true;
  }

  public apply(init: boolean | null): void {
    if (this.discardChangedOwnerFilters()) return;
    const datePickerRange = this.activeDatePickerRange;
    datePickerRange?.normaliseDateRange();
    const dateRangeErrors = datePickerRange?.validateDateRange() ?? [];
    // Save filters as query parameters for current route
    const queryParams: Record<string, string> = {};
    if (this.selected.jurisdiction) {
      queryParams[WorkbasketFiltersComponent.PARAM_JURISDICTION] = this.selected.jurisdiction.id;
    }
    if (this.selected.caseType) {
      queryParams[WorkbasketFiltersComponent.PARAM_CASE_TYPE] = this.selected.caseType.id;
    }
    const selectedCaseStateIds = (this.selected.caseState || []).map(state => state.id);
    if (selectedCaseStateIds.length > 0) {
      queryParams[WorkbasketFiltersComponent.PARAM_CASE_STATE] = selectedCaseStateIds.join(',');
    }
    // without explicitly preserving alerts any message on the page
    // would be cleared out because of this initial navigation.
    // The above is only true if no alerts were set prior to loading case list page.
    if (!this.alertService.isPreserveAlerts()) {
      this.alertService.setPreserveAlerts(!this.initialised);
    }
    if (!this.hasDynamicFormControls() && init !== true) {
      const storedFormGroup = safeJsonParse<unknown>(
        this.getOwnedLocalStorage(FORM_GROUP_VAL_LOC_STORAGE),
        null
      );
      if (storedFormGroup && typeof storedFormGroup === 'object' && !Array.isArray(storedFormGroup)) {
        const storedValues = storedFormGroup as Record<string, unknown>;
        this.formGroup.patchValue({
          [DatePickerRangeComponent.DATE_FROM]: storedValues[DatePickerRangeComponent.DATE_FROM] ?? null,
          [DatePickerRangeComponent.DATE_TO]: storedValues[DatePickerRangeComponent.DATE_TO] ?? null
        });
        this.selected.formGroup = Object.keys(storedFormGroup).length > 0 ? storedFormGroup as FormGroup : null;
      } else {
        this.selected.formGroup = null;
      }
    } else {
      // Update form group filters
      this.updateFormGroupFilters();

      this.selected.formGroup = this.formGroup;
    }
    this.selected.init = init;
    this.selected.page = 1;
    this.selected.metadataFields = this.getMetadataFields();
    if (init && dateRangeErrors.length === 0) {
      this.setOwnedLocalStorage(SAVED_QUERY_PARAM_LOC_STORAGE, JSON.stringify(queryParams));
      if (Object.keys(this.formGroup.controls).length > 0) {
        // Find all "special case" JudicialUser FormControl keys and remove the corresponding values from the
        // FormGroup value because these values are not intended to be stored and subsequently passed as query string
        // parameters when calling searchCases API endpoint
        const judicialUserControlValuesToRemove =
          Object.keys(this.formGroup.controls).filter((key) => key.endsWith('_judicialUserControl'));
        judicialUserControlValuesToRemove.forEach((controlKey) => delete this.formGroup.value[controlKey]);
        this.setOwnedLocalStorage(FORM_GROUP_VAL_LOC_STORAGE, JSON.stringify(this.formGroup.value));
      }
    }
    // Announce selected jurisdiction via JurisdictionService
    if (this.selected.jurisdiction) {
      // Set the selected case type as the current case type of the selected jurisdiction
      this.selected.jurisdiction.currentCaseType = this.selected.caseType;
      this.jurisdictionService.announceSelectedJurisdiction(this.selected.jurisdiction);
    }
    // Apply filters
    this.onApply.emit({ selected: this.selected, queryParams });
    this.setFocusToTop();
  }

  private cancelPendingReset(): void {
    if (this.resetTimer !== undefined) {
      clearTimeout(this.resetTimer);
      this.resetTimer = undefined;
    }
  }

  public reset(): void {
    if (this.discardChangedOwnerFilters()) return;
    this.cancelPendingReset();
    this.windowService.removeLocalStorage(FORM_GROUP_VAL_LOC_STORAGE);
    this.windowService.removeLocalStorage(SAVED_QUERY_PARAM_LOC_STORAGE);
    this.activeDatePickerRange?.reset();
    this.resetTimer = setTimeout(() => {
      this.resetTimer = undefined;
      if (this.discardChangedOwnerFilters()) return;
      this.resetFieldsWhenNoDefaults();
      this.onReset.emit(true);
    }, 500);
  }

  public onDateRangeValidationErrors(errors: WorkbasketFilterValidationError[]): void {
    this.validationErrors.emit(errors);
  }

  private getOwnedLocalStorage(key: string): string | null {
    const rawValue = this.windowService.getLocalStorage(key);
    if (!rawValue) {
      return null;
    }
    const ownerHash = this.getFilterOwnerHash();
    const stored = safeJsonParse<unknown>(rawValue, null);
    if (ownerHash && stored && typeof stored === 'object' && !Array.isArray(stored)) {
      const record = stored as Record<string, unknown>;
      if (record.ownerHash === ownerHash && typeof record.value === 'string') {
        return record.value;
      }
    }
    // Legacy entries have no provable owner. Discard them rather than restoring
    // one user's case criteria into another user's session.
    this.windowService.removeLocalStorage(key);
    return null;
  }

  private setOwnedLocalStorage(key: string, value: string): void {
    const ownerHash = this.getFilterOwnerHash();
    if (!ownerHash) {
      // Without an authenticated owner hash, persistence cannot be isolated.
      this.windowService.removeLocalStorage(key);
      return;
    }
    this.windowService.setLocalStorage(key, JSON.stringify({ ownerHash, value }));
  }

  private getFilterOwnerHash(): string | undefined {
    try {
      if (typeof window === 'undefined') {
        return undefined;
      }
      const userDetails = safeJsonParse<unknown>(window.sessionStorage.getItem('userDetails'), null);
      if (!userDetails || typeof userDetails !== 'object' || Array.isArray(userDetails)) {
        return undefined;
      }
      const ownerHash = (userDetails as Record<string, unknown>).filterOwnerHash;
      return typeof ownerHash === 'string' && ownerHash.trim().length > 0 ? ownerHash : undefined;
    } catch {
      return undefined;
    }
  }

  public getMetadataFields(): string[] | undefined {
    if (this.workbasketInputs) {
      return this.workbasketInputs
        .filter(workbasketInput => workbasketInput.field.metadata === true)
        .map(workbasketInput => workbasketInput.field.id);
    }
  }

  public onJurisdictionIdChange() {
    if (this.discardChangedOwnerFilters()) return;
    this.clearStoredWorkbasketFilterValues();
    if (this.selected.jurisdiction) {
      this.jurisdictionService.announceSelectedJurisdiction(this.selected.jurisdiction);
      this.selectedJurisdictionCaseTypes = this.selected.jurisdiction.caseTypes.length > 0
        ? this.selected.jurisdiction.caseTypes : null;
      // Line was too long for linting so refactored it.
      if (this.workbasketDefaults && this.selectedJurisdictionCaseTypes) {
        this.selected.caseType = this.selectedJurisdictionCaseTypes[0];
      } else {
        this.selected.caseType = null;
      }

      this.selected.caseState = [];
      this.clearWorkbasketInputs();

      if (!this.isApplyButtonDisabled()) {
        this.onCaseTypeIdChange(false);
      }
    } else {
      this.clearWorkbasketInputs();
      this.resetCaseType();
      this.resetCaseState();
    }
  }

  public onCaseTypeIdChange(clearStoredValues = true): void {
    if (this.discardChangedOwnerFilters()) return;
    if (clearStoredValues) {
      this.clearStoredWorkbasketFilterValues();
    }
    if (this.selected.caseType) {
      this.selectedCaseTypeStates = this.sortStates(this.selected.caseType.states ?? []);
      this.selected.caseState = [];
      this.clearWorkbasketInputs();
      if (!this.isApplyButtonDisabled()) {
        const requestId = ++this.inputRequestId;
        this.workbasketInputSubscription = this.workbasketInputFilterService.getWorkbasketInputs(this.selected.jurisdiction.id, this.selected.caseType.id).pipe(
          take(1)
        ).subscribe(workbasketInputs => {
          if (requestId !== this.inputRequestId || this.discardChangedOwnerFilters()) return;
          this.workbasketInputsReady = true;
          this.workbasketInputs = [...workbasketInputs].sort(compareOrder);
          const formValue = this.getOwnedLocalStorage(FORM_GROUP_VAL_LOC_STORAGE);
          const savedFormValues = safeJsonParse<unknown>(formValue);
          const savedFormValuesObject = savedFormValues && typeof savedFormValues === 'object' && !Array.isArray(savedFormValues)
            ? savedFormValues as Record<string, unknown>
            : null;

          workbasketInputs.forEach(item => {
            if (item.field.elementPath) {
              item.field.id = `${item.field.id}.${item.field.elementPath}`;
            }
            item.field.label = item.label;
            if (savedFormValuesObject) {
              item.field.value = savedFormValuesObject[item.field.id];
            }
          });
        }, error => {
          if (requestId === this.inputRequestId) {
            this.logger.error('Workbasket input fields request will be discarded.', { error });
          }
        });
      }
    } else {
      this.clearWorkbasketInputs();
      this.resetCaseState();
    }
  }

  public isCaseTypesDropdownDisabled(): boolean {
    return !this.selectedJurisdictionCaseTypes;
  }

  public isCaseStatesDropdownDisabled(): boolean {
    return !this.selected.caseType || !(this.selected.caseType.states && this.selected.caseType.states.length > 0);
  }

  public isApplyButtonDisabled(): boolean {
    return !(this.selected.jurisdiction && this.selected.caseType);
  }

  public isSearchableAndWorkbasketInputsReady(): boolean {
    return this.selected.jurisdiction && this.selected.caseType && this.workbasketInputsReady;
  }

  /**
   * This method is used to clear the previously used
   * form group control filter values to make sure only the
   * currently selected form group control filter values are present.
   *
   * Has been implemented for 'Region and FRC filters' and can be extended
   * in future to incorporate other dynamic filters.
   */
  public updateFormGroupFilters(): void {
    // Read the form group from local storage
    const formGroupLS = safeJsonParse<Record<string, unknown>>(
      this.getOwnedLocalStorage(FORM_GROUP_VAL_LOC_STORAGE),
      null
    );

    // Form group local storage is available and contains regionList property
    if (formGroupLS && Object.prototype.hasOwnProperty.call(formGroupLS, REGION_LIST_AND_FRC_FILTER)) {
      const regionListControl = this.formGroup.get(REGION_LIST_AND_FRC_FILTER);
      if (regionListControl) {
        // If regionList value does not match between local storage and form group
        // then the filter value has been changed and we need to clear the old filter values
        if (formGroupLS[REGION_LIST_AND_FRC_FILTER] !== regionListControl.value) {
          for (const key in formGroupLS) {
            if (Object.prototype.hasOwnProperty.call(formGroupLS, key)) {
              const value = formGroupLS[key];
              // Clear the filter form group control values if it has a value in local storage
              // The regionList form group control value should be ignored as it always contain the latest value
              if (key !== REGION_LIST_AND_FRC_FILTER && value !== null) {
                this.formGroup.get(key)?.setValue(null);
              }
            }
          }
        }
      }
    }
  }

  private sortStates(states: WorkbasketCaseState[]): WorkbasketCaseState[] {
    return [...states].sort(compareOrder);
  }

  /**
   * Try to initialise filters based on query parameters or workbasket defaults.
   * Query parameters, when available, take precedence over workbasket defaults.
   */
  private initFilters(init: boolean, clearCaseState = false) {
    if (this.discardChangedOwnerFilters()) return;
    const savedQueryParams = safeJsonParse<unknown>(this.getOwnedLocalStorage(SAVED_QUERY_PARAM_LOC_STORAGE));
    const routeSnapshot = {
      queryParams: savedQueryParams && typeof savedQueryParams === 'object' && !Array.isArray(savedQueryParams)
        ? savedQueryParams as Record<string, string>
        : this.route.snapshot.queryParams
    };
    const selectedJurisdictionId = routeSnapshot.queryParams[WorkbasketFiltersComponent.PARAM_JURISDICTION] ||
      (this.defaults && this.defaults.jurisdiction_id);
    if (selectedJurisdictionId) {
      this.selected.jurisdiction = this.jurisdictions.find(j => selectedJurisdictionId === j.id);
      if (this.selected.jurisdiction && this.selected.jurisdiction.caseTypes.length > 0) {
        this.selectedJurisdictionCaseTypes = this.selected.jurisdiction.caseTypes;
        this.selected.caseType = this.selectCaseType(this.selected, this.selectedJurisdictionCaseTypes, routeSnapshot);
        if (this.selected.caseType) {
          this.onCaseTypeIdChange(false);
          this.selected.caseState = clearCaseState
            ? []
            : this.selectCaseStates(this.selected.caseType, routeSnapshot);
        }
        this.workbasketDefaults = true;
      }
    } else {
      this.selected.jurisdiction = null;
      this.selected.caseType = null;
    }
    this.apply(init);
  }

  private selectCaseStates(caseType: WorkbasketCaseType, routeSnapshot: Pick<ActivatedRouteSnapshot, 'queryParams'>): WorkbasketCaseState[] {
    if (!caseType) return [];
    const selectedCaseStateIds = this.selectCaseStateIdsFromQueryOrDefaults(routeSnapshot, this.defaults?.state_id);
    return (this.selectedCaseTypeStates || caseType.states || [])
      .filter(caseState => selectedCaseStateIds.includes(caseState.id));
  }

  private selectCaseStateIdsFromQueryOrDefaults(routeSnapshot: Pick<ActivatedRouteSnapshot, 'queryParams'>, defaultCaseStateId?: string | null): string[] {
    const queryState = routeSnapshot.queryParams[WorkbasketFiltersComponent.PARAM_CASE_STATE] as string | string[] | undefined;
    const stateValue = queryState || defaultCaseStateId;
    if (!stateValue) return [];
    const stateIds = Array.isArray(stateValue) ? stateValue : String(stateValue).split(',');
    return stateIds.map(stateId => String(stateId).trim()).filter(Boolean);
  }

  private selectCaseType(selected: { jurisdiction?: WorkbasketJurisdiction | null }, caseTypes: WorkbasketCaseType[], routeSnapshot: Pick<ActivatedRouteSnapshot, 'queryParams'>): WorkbasketCaseType | null {
    let caseType;
    if (selected.jurisdiction) {
      const selectedCaseTypeId = this.selectCaseTypeIdFromQueryOrDefaults(routeSnapshot, (this.defaults && this.defaults.case_type_id));
      caseType = caseTypes.find(ct => selectedCaseTypeId === ct.id);
    }
    return caseType ? caseType : caseTypes[0];
  }

  private selectCaseTypeIdFromQueryOrDefaults(routeSnapshot: Pick<ActivatedRouteSnapshot, 'queryParams'>, defaultCaseTypeId?: string): string {
    return routeSnapshot.queryParams[WorkbasketFiltersComponent.PARAM_CASE_TYPE] || defaultCaseTypeId;
  }

  private resetFieldsWhenNoDefaults() {
    this.resetCaseState();
    this.resetCaseType();
    this.clearWorkbasketInputs();
    this.workbasketDefaults = false;
    this.selected.jurisdiction = null;
    this.initialised = false;
    this.initFilters(true, true);
  }

  private clearWorkbasketInputs() {
    this.workbasketInputSubscription?.unsubscribe();
    this.inputRequestId += 1;
    this.workbasketInputsReady = false;
    this.workbasketInputs = [];
    const dateFrom = this.formGroup.get(DatePickerRangeComponent.DATE_FROM) ?? new FormControl(null);
    const dateTo = this.formGroup.get(DatePickerRangeComponent.DATE_TO) ?? new FormControl(null);
    this.formGroup = new FormGroup({
      [DatePickerRangeComponent.DATE_FROM]: dateFrom,
      [DatePickerRangeComponent.DATE_TO]: dateTo
    });
  }

  private createFormGroup(): FormGroup {
    return new FormGroup({
      [DatePickerRangeComponent.DATE_FROM]: new FormControl(null),
      [DatePickerRangeComponent.DATE_TO]: new FormControl(null)
    });
  }

  private hasDynamicFormControls(): boolean {
    return Object.keys(this.formGroup.controls).some(controlName => !DatePickerRangeComponent.isRangeControl(controlName));
  }

  private clearStoredWorkbasketFilterValues() {
    this.windowService.removeLocalStorage(FORM_GROUP_VAL_LOC_STORAGE);
  }

  private resetCaseState() {
    if (this.defaults) this.defaults.state_id = null;
    this.selected.caseState = [];
    this.selectedCaseTypeStates = null;
  }

  private resetCaseType() {
    this.selected.caseType = undefined; // option should be blank rather than "Select a value" in case of reset.
    this.selectedJurisdictionCaseTypes = null;
  }

  private setFocusToTop() {
    window.scrollTo(0, 0);

    const topContainer = this.resultsHeadingId == null
      ? document.getElementById('search-result-heading__text')
        ?? document.querySelector<HTMLElement>('caption .search-result-heading__text')
      : document.getElementById(this.resultsHeadingId);
    if (topContainer) {
      topContainer.focus();
    }
  }

}
