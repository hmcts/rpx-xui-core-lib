import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormControl, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { forkJoin, Observable, of, Subscription } from 'rxjs';
import { catchError, debounceTime, filter, map, switchMap, take, takeUntil, tap } from 'rxjs/operators';
import { Constants } from '../../../commons/constants';
import { StaffUser, parseStaffUserSearchConfiguration } from '../../../domain/work-allocation';
import { HmctsServiceDetail } from '../../../domain/case-flag';
import { CaseFlagRefdataService, FieldsUtils, FormValidatorsService, JurisdictionService } from '../../../services';
import { CaseworkerService } from '../../case-editor/services/case-worker.service';
import { WriteComplexFieldComponent } from '../complex/write-complex-field.component';
import { IsCompoundPipe } from '../utils/is-compound.pipe';
import { CaseNotifier } from '../../case-editor/services/case.notifier';

@Component({
  selector: 'ccd-write-staff-user-field',
  templateUrl: './write-staff-user-field.component.html',
  standalone: false
})
export class WriteStaffUserFieldComponent extends WriteComplexFieldComponent implements OnInit, OnDestroy {
  public readonly minSearchCharacters = 2;
  public staffUserControl: FormControl;
  public jurisdiction: string;
  public caseType: string;
  public filteredStaffUsers$: Observable<StaffUser[]>;
  public showAutocomplete = false;
  public noResults = false;
  public invalidSearchTerm = false;
  public searchTerm = '';
  public errors: ValidationErrors;
  public staffUserSelected = false;
  public jurisdictionSubscription: Subscription;
  private readonly notifierSubscription: Subscription;
  private hydrationSubscription?: Subscription;

  constructor(
    private readonly jurisdictionService: JurisdictionService,
    private readonly caseFlagRefdataService: CaseFlagRefdataService,
    private readonly caseworkerService: CaseworkerService,
    compoundPipe: IsCompoundPipe,
    validatorsService: FormValidatorsService,
    private readonly caseNotifier: CaseNotifier
  ) {
    super(compoundPipe, validatorsService);
    this.jurisdictionSubscription = this.jurisdictionService.getSelectedJurisdiction()?.subscribe(jurisdiction => {
      if (jurisdiction?.currentCaseType) {
        this.jurisdiction = jurisdiction.id ?? this.jurisdiction;
        this.caseType = jurisdiction.currentCaseType.id ?? this.caseType;
      }
    });
    this.notifierSubscription = this.caseNotifier.caseView.subscribe(caseDetails => {
      if (caseDetails) {
        this.jurisdiction = caseDetails.case_type?.jurisdiction?.id ?? this.jurisdiction;
        this.caseType = caseDetails.case_type?.id ?? this.caseType;
      }
    });
  }

  public ngOnInit(): void {
    super.ngOnInit();
    this.staffUserControl = new FormControl(this.caseField.value);

    const validationGroup = this.parent instanceof FormGroup ? this.parent : this.formGroup;
    validationGroup.setControl(`${this.caseField.id}_staffUserControl`, this.staffUserControl);
    FieldsUtils.addCaseFieldAndComponentReferences(this.staffUserControl, this.caseField, this);
    this.setupValidation();
    if (this.caseField.value?.idamId) {
      this.loadStaffUser(this.caseField.value.idamId);
    }

    this.filteredStaffUsers$ = this.staffUserControl.valueChanges.pipe(
      tap(input => {
        this.showAutocomplete = false;
        if (typeof input === 'string') {
          this.staffUserSelected = false;
        }
      }),
      filter(input => typeof input === 'string'),
      debounceTime(300),
      map(input => input as string),
      tap(searchTerm => {
        this.searchTerm = searchTerm;
        this.invalidSearchTerm = false;
      }),
      filter((searchTerm: string) => searchTerm && searchTerm.length > this.minSearchCharacters),
      switchMap((searchTerm: string) => this.filterStaffUsers(searchTerm).pipe(
        tap(staffUsers => {
          this.showAutocomplete = true;
          this.noResults = !this.invalidSearchTerm && staffUsers.length === 0;
        })
      ))
    );
  }

  public loadStaffUser(idamId: string): void {
    if (idamId) {
      this.hydrationSubscription?.unsubscribe();
      const control = this.staffUserControl;
      const initialValue = control.value;
      const edit = control.valueChanges.pipe(filter(value => value !== initialValue));
      this.hydrationSubscription = this.caseworkerService.getUserByIdamId(idamId).pipe(
        take(1),
        catchError(() => of(null)),
        switchMap(caseworker => {
          if (caseworker) {
            const staffUser: StaffUser = {
              idamId: caseworker.idamId,
              displayName: `${caseworker.firstName} ${caseworker.lastName}`.trim(),
              ...(caseworker.email ? { emailId: caseworker.email } : {})
            };
            control.setValue(staffUser, { emitEvent: false });
            this.staffUserSelected = true;
            return of(null);
          }
          return this.jurisdictionService.getJudicialUserByIdamId(idamId);
        }),
        takeUntil(edit)
      ).subscribe(judicialUser => {
        if (judicialUser) {
          const staffUser: StaffUser = {
            idamId: judicialUser.idamId,
            displayName: judicialUser.fullName || judicialUser.knownAs || '',
            ...(judicialUser.emailId ? { emailId: judicialUser.emailId } : {})
          };
          control.setValue(staffUser, { emitEvent: false });
          this.staffUserSelected = true;
        }
      });
    }
  }

  public filterStaffUsers(searchTerm: string): Observable<StaffUser[]> {
    const configuration = parseStaffUserSearchConfiguration(this.getDisplayContextParameter());
    if (!configuration.valid) {
      this.invalidSearchTerm = true;
      return of([]);
    }

    return this.resolveServiceDetails().pipe(
      switchMap(serviceDetails => {
        const searches: Observable<StaffUser[]>[] = [];
        if (configuration.configuration.staffRoleCategories.length) {
          searches.push(this.caseworkerService.searchStaffUsers(
            [serviceDetails.ccd_service_name],
            searchTerm,
            configuration.configuration.staffRoleCategories));
        }
        if (configuration.configuration.includesJudicial) {
          searches.push(this.jurisdictionService.searchJudicialUsers(
            searchTerm, serviceDetails.service_code).pipe(
            map(judicialUsers => judicialUsers.map(judicialUser => ({
              idamId: judicialUser.idamId,
              displayName: judicialUser.fullName || '',
              ...(judicialUser.emailId ? { emailId: judicialUser.emailId } : {})
            })))
          ));
        }
        return forkJoin(searches).pipe(map(results => this.removeDuplicateUsers(results)));
      }),
      catchError(() => {
        this.invalidSearchTerm = true;
        return of([]);
      })
    );
  }

  public resolveServiceCode(): Observable<string> {
    return this.resolveServiceDetails().pipe(map(serviceDetails => serviceDetails.service_code));
  }

  public resolveServiceDetails(): Observable<HmctsServiceDetail> {
    const caseType = this.getBaseCaseType();
    return this.caseFlagRefdataService.getHmctsServiceDetailsByCaseType(caseType).pipe(
      catchError(() => this.caseFlagRefdataService.getHmctsServiceDetailsByServiceName(this.jurisdiction)),
      map(serviceDetails => serviceDetails[0])
    );
  }

  public setupValidation(): void {
    this.complexGroup.get('idamId')?.clearValidators();
    if (this.caseField.display_context === Constants.MANDATORY) {
      this.staffUserControl.addValidators(Validators.required);
    }
    this.staffUserControl.addValidators(control => typeof control.value === 'string' ? { required: true } : null);
    this.staffUserControl.updateValueAndValidity();
  }

  public displayStaffUser(staffUser?: StaffUser): string | undefined {
    return staffUser?.displayName;
  }

  // Preserve the Toolkit public contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public onSelectionChange(event: any): void {
    if (event.source.selected === false) {
      return;
    }
    this.hydrationSubscription?.unsubscribe();
    this.caseField.value = {
      idamId: event.source.value.idamId
    };
    this.complexGroup.get('idamId')?.setValue(this.caseField.value.idamId);
    this.staffUserSelected = true;
  }

  // Preserve the Toolkit public contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public onBlur(event: any): void {
    if (event.relatedTarget?.role !== 'option' && !this.staffUserSelected) {
      this.staffUserControl.setValue(null);
    }

    if (!this.staffUserControl.value) {
      this.caseField.value = null;
      this.complexGroup.get('idamId')?.setValue(null);
    }
  }

  public ngOnDestroy(): void {
    this.hydrationSubscription?.unsubscribe();
    this.jurisdictionSubscription?.unsubscribe();
    this.notifierSubscription?.unsubscribe();
  }

  private getBaseCaseType(): string {
    const caseType = this.caseType || this.jurisdictionService.getSelectedJurisdiction()?.getValue()?.currentCaseType?.id;
    return caseType?.split('-')[0];
  }

  /**
   * The search filters are configured through the field's display_context_parameter, for example
   * `#ARGUMENT(CATEGORY-LEGAL-OPS,CATEGORY-ADMIN,REGION-1235)`.
   *
   * When this component is rendered for a field nested within a complex type or collection, the
   * CaseField instance handed to the component can be the child definition, which does not always
   * carry the parameter. Fall back to the matching field in the page's context fields.
   */
  private getDisplayContextParameter(): string {
    return this.caseField?.display_context_parameter
      || this.caseFields?.find(caseField => caseField.id === this.caseField?.field_type?.id)?.display_context_parameter;
  }

  private removeDuplicateUsers(results: StaffUser[][]): StaffUser[] {
    const usersByIdamId = new Map<string, StaffUser>();
    results.forEach(users => users.forEach(user => {
      if (!usersByIdamId.has(user.idamId)) {
        usersByIdamId.set(user.idamId, user);
      }
    }));
    return Array.from(usersByIdamId.values());
  }
}
