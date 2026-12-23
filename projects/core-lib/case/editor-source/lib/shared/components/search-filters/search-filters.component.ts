import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Optional, Output } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { tap } from 'rxjs/operators';
import { compressToUTF16, decompressFromUTF16} from 'lz-string';

import { CaseField } from '../../domain/definition/case-field.model';
import { CaseState } from '../../domain/definition/case-state.model';
import { CaseTypeLite } from '../../domain/definition/case-type-lite.model';
import { Jurisdiction } from '../../domain/definition/jurisdiction.model';
import { FieldsUtils } from '../../services/fields/fields.utils';
import { JurisdictionService } from '../../services/jurisdiction/jurisdiction.service';
import { StructuredLoggerService } from '../../services/logging';
import { OrderService } from '../../services/order/order.service';
import { SearchService } from '../../services/search/search.service';
import { WindowService } from '../../services/window/window.service';
import { SearchInput } from './domain/search-input.model';

const JURISDICTION_LOC_STORAGE = 'search-jurisdiction';
const META_FIELDS_LOC_STORAGE = 'search-metadata-fields';
const FORM_GROUP_VALUE_LOC_STORAGE = 'search-form-group-value';
const CASE_TYPE_LOC_STORAGE = 'search-caseType';
@Component({
  selector: 'ccd-search-filters',
  templateUrl: './search-filters.component.html',
  standalone: false
})

export class SearchFiltersComponent implements OnInit {
  private readonly logger = new StructuredLoggerService();

  public readonly PARAM_JURISDICTION = 'jurisdiction';
  public readonly PARAM_CASE_TYPE = 'case-type';
  public readonly PARAM_CASE_STATE = 'case-state';
  public caseFields: CaseField[];

  @Input()
  public jurisdictions: Jurisdiction[];

  @Input()
  public autoApply: boolean;

  @Input()
  public resultsHeadingId?: string | null;

  @Output()
  // Preserve the Toolkit output type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public onApply: EventEmitter<any> = new EventEmitter();

  @Output()
  // Preserve the Toolkit output type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public onReset: EventEmitter<any> = new EventEmitter();

  @Output()
  // Preserve the Toolkit output type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public onJurisdiction: EventEmitter<any> = new EventEmitter();

  public searchInputs: SearchInput[];
  public searchInputsReady: boolean;

  public selected: {
    jurisdiction?: Jurisdiction,
    caseType?: CaseTypeLite,
    formGroup?: FormGroup,
    caseState?: CaseState,
    page?: number,
    metadataFields?: string[]
  };

  public selectedJurisdictionCaseTypes?: CaseTypeLite[];

  public formGroup: FormGroup = new FormGroup({});

  constructor(private readonly searchService: SearchService,
    private readonly orderService: OrderService,
    private readonly jurisdictionService: JurisdictionService,
    private readonly windowService: WindowService,
    @Optional() private readonly changeDetectorRef?: ChangeDetectorRef) {
    this.selected = {};
  }

  public ngOnInit(): void {
    // Legacy search criteria have no verified user owner.
    try {
      this.windowService.removeLocalStorage(FORM_GROUP_VALUE_LOC_STORAGE);
    } catch {
      this.logger.warn('Legacy search criteria could not be removed from local storage.');
    }
    const savedJurisdiction = this.getValuesFromLocalStorage();
    const jurisdiction = this.jurisdictions.some(item => item.id === savedJurisdiction?.id)
      ? savedJurisdiction : null;
    if (this.jurisdictions.length === 1 || jurisdiction) {
      this.selected.jurisdiction = this.jurisdictions[0];
      if(jurisdiction) {
        this.selected.jurisdiction = this.jurisdictions
          .filter(j => j.id === jurisdiction.id)[0];
        if(jurisdiction.currentCaseType &&
          this.selected.jurisdiction.caseTypes.find(ct => ct.id === jurisdiction.currentCaseType.id)) {
          this.selected.jurisdiction.currentCaseType = jurisdiction.currentCaseType;
        } else {
          this.selected.jurisdiction.currentCaseType = this.selected.jurisdiction.caseTypes[0];
        }
      }
      this.onJurisdictionIdChange();
    }
    if (this.selected) {
      this.selected.formGroup = this.formGroup;
      this.selected.page = 1;
      this.selected.metadataFields = this.getMetadataFields();
    }
    this.onApply.emit({
      selected: this.selected,
      queryParams: this.getQueryParams()
    });

  }

  public reset(): void {
    this.windowService.removeLocalStorage(FORM_GROUP_VALUE_LOC_STORAGE);
    this.windowService.removeLocalStorage(CASE_TYPE_LOC_STORAGE);
    this.windowService.removeLocalStorage(JURISDICTION_LOC_STORAGE);
    this.windowService.removeLocalStorage(META_FIELDS_LOC_STORAGE);
    this.selected = {};
    if (this.jurisdictions.length === 1) {
      this.selected.jurisdiction = this.jurisdictions[0];
      this.onJurisdictionIdChange();
    }
    this.onReset.emit();
  }

  public apply(): void {
    this.selected.formGroup = this.formGroup;
    this.selected.page = 1;
    this.selected.metadataFields = this.getMetadataFields();
    this.populateValuesInLocalStorage();
    this.onApply.emit({
      selected: this.selected,
      queryParams: this.getQueryParams()
    });
    this.setFocusToTop();
  }

  public populateValuesInLocalStorage(): void {
    this.windowService.setLocalStorage(FORM_GROUP_VALUE_LOC_STORAGE, JSON.stringify(this.selected.formGroup.value));
    this.windowService.setLocalStorage(META_FIELDS_LOC_STORAGE, JSON.stringify(this.selected.metadataFields));
    try {
      const compJurisd = compressToUTF16(JSON.stringify(this.selected.jurisdiction));
      this.windowService.setLocalStorage(JURISDICTION_LOC_STORAGE, compJurisd);
     } catch {
      this.windowService.setLocalStorage(JURISDICTION_LOC_STORAGE, null);
    }
    if (this.selected.caseType) {
      this.windowService.setLocalStorage(CASE_TYPE_LOC_STORAGE, JSON.stringify(this.selected.caseType));
    }
  }

  public getValuesFromLocalStorage(): Jurisdiction {
    const jurisdiction = this.windowService.getLocalStorage(JURISDICTION_LOC_STORAGE);
    if (jurisdiction) {
      try {
        const localStorageJurisdiction = JSON.parse(decompressFromUTF16(jurisdiction));
        if (localStorageJurisdiction) {
          return localStorageJurisdiction;
        }
      } catch (error) {
        this.logger.error('Failed to retrieve jurisdiction from local storage.', { error });
        this.windowService.removeLocalStorage(JURISDICTION_LOC_STORAGE);
      }
    }
    return null;
  }

  public getMetadataFields(): string[] {
    if (this.searchInputs) {
      return this.searchInputs
        .filter(searchInput => searchInput.field.metadata === true)
        .map(searchInput => searchInput.field.id);
    }
  }

  public isSearchable(): boolean {
    let result: boolean;
    result = this.selected.jurisdiction !== undefined && this.selected.jurisdiction !== null;
    result = result && this.selected.caseType !== undefined && this.selected.caseType !== null;
    return result;
  }

  public isSearchableAndSearchInputsReady(): boolean {
    return this.isSearchable() && this.searchInputsReady;
  }

  public onJurisdictionIdChange(): void {
    this.selected.caseType = null;
    this.selectedJurisdictionCaseTypes = this.selected?.jurisdiction?.caseTypes;
    this.selectCaseType(this.selectedJurisdictionCaseTypes);
    this.jurisdictionService.announceSelectedJurisdiction(this.selected.jurisdiction);
    this.onJurisdiction.emit(this.selected.jurisdiction);
  }

  public onCaseTypeIdChange(): void {
    if (this.selected.jurisdiction && this.selected.caseType) {
      this.selected.jurisdiction.currentCaseType = this.selected.caseType;
      this.jurisdictionService.announceSelectedJurisdiction(this.selected.jurisdiction)
    }
    this.formGroup = new FormGroup({});
    this.searchInputsReady = false;
    this.searchInputs = [];
    this.searchService.getSearchInputs(
      this.selected.jurisdiction.id,
      this.selected.caseType.id
    ).pipe(
      tap(() => this.searchInputsReady = true)
    ).subscribe(searchInputs => {
      this.searchInputs = searchInputs.sort(this.orderService.sortAsc);

      searchInputs.forEach(item => {
        if (item.field.elementPath) {
          item.field.id = `${item.field.id}.${item.field.elementPath}`;
        }
        item.field.label = item.label;
      });
      this.getCaseFields();
      this.changeDetectorRef?.markForCheck();
    }, error => this.logger.error('Search input fields request will be discarded.', { error }));
  }

  public isJurisdictionSelected(): boolean {
    return this.selected.jurisdiction === null ||
      this.selected.jurisdiction === undefined;
  }

  private getQueryParams() {
    // Save filters as query parameters for current route
    const queryParams: Record<string, string> = {};
    if (this.selected?.jurisdiction) {
      queryParams[this.PARAM_JURISDICTION] = this.selected.jurisdiction.id;
    }
    if (this.selected?.caseType) {
      queryParams[this.PARAM_CASE_TYPE] = this.selected.caseType.id;
    }
    if (this.selected?.caseState) {
      queryParams[this.PARAM_CASE_STATE] = this.selected.caseState.id;
    }
    return queryParams;
  }

  private selectCaseType(caseTypes: CaseTypeLite[]) {
    if (caseTypes && caseTypes.length > 0) {
      this.selected.caseType = caseTypes[0];
      const caseType = this.windowService.getLocalStorage(CASE_TYPE_LOC_STORAGE);
      const caseTypeObject = this.parseStoredObject(CASE_TYPE_LOC_STORAGE, caseType);
      if (caseTypeObject) {
        const result = caseTypes.filter(c => c.id === caseTypeObject.id);
        if (result !== undefined && result.length > 0) {
          this.selected.caseType = result[0];
        } else {
          this.selected.caseType = caseTypes[0];
        }
      } else {
        this.selected.caseType = caseTypes[0];
      }
      this.selected.jurisdiction.currentCaseType = this.selected.caseType;
      this.onCaseTypeIdChange();
    }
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

  private getCaseFields(): void {
    if (this.searchInputs) {
      this.caseFields = this.searchInputs.map(item => FieldsUtils.convertToCaseField(item.field));
    }
  }

  private parseStoredObject(key: string, value: string | null): Record<string, unknown> | null {
    if (!value) {
      return null;
    }
    try {
      const parsed: unknown = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      this.logger.error('Saved search filter has an invalid stored shape.', { key });
    } catch (error) {
      this.logger.error('Failed to retrieve search filter from local storage.', { key, error });
    }
    this.windowService.removeLocalStorage(key);
    return null;
  }
}
