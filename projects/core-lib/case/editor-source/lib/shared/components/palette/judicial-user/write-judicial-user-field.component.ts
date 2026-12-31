import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormControl, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { MatAutocompleteSelectedEvent, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { Observable, Subscription, of } from 'rxjs';
import { catchError, debounceTime, filter, map, switchMap, take, takeUntil, tap } from 'rxjs/operators';
import { Constants } from '../../../commons/constants';
import { JudicialUserModel } from '../../../domain/jurisdiction';
import { CaseFlagRefdataService, FieldsUtils, FormValidatorsService, JurisdictionService, SessionStorageService } from '../../../services';
import { WriteComplexFieldComponent } from '../complex/write-complex-field.component';
import { IsCompoundPipe } from '../utils/is-compound.pipe';
import { CaseNotifier } from '../../case-editor/services/case.notifier';

@Component({
  selector: 'ccd-write-judicial-user-field',
  styleUrls: ['./write-judicial-user-field.component.scss'],
  templateUrl: './write-judicial-user-field.component.html',
  standalone: false
})
export class WriteJudicialUserFieldComponent extends WriteComplexFieldComponent implements OnInit, OnDestroy {

  @ViewChild(MatAutocompleteTrigger) public autocompleteTrigger: MatAutocompleteTrigger;

  public readonly minSearchCharacters = 2;

  public judicialUserControl: FormControl;
  public jurisdiction: string;
  public caseType: string;
  public showAutocomplete = false;
  public filteredJudicialUsers$: Observable<JudicialUserModel[]>;
  public searchTerm = '';
  public noResults = false;
  public errors: ValidationErrors;
  public invalidSearchTerm = false;
  public judicialUserSelected = false;
  public jurisdictionSubscription: Subscription;
  private notifierSubscription: Subscription;
  private hydrationSubscription?: Subscription;

  constructor(private readonly jurisdictionService: JurisdictionService,
              _sessionStorageService: SessionStorageService,
              private readonly caseFlagRefDataService: CaseFlagRefdataService,
              compoundPipe: IsCompoundPipe,
              validatorsService: FormValidatorsService,
              private readonly caseNotifier: CaseNotifier) {
    super(compoundPipe, validatorsService);
    // We need to caseType from the case list filters as well as the case notifier, because the judicial user component
    // can be used in the case list before any case is opened, thus the caseNotifier has nothing to notify
    this.jurisdictionSubscription = this.jurisdictionService.getSelectedJurisdiction()?.subscribe({
      next: (jurisdiction) => {
        if (jurisdiction?.currentCaseType) {
          this.jurisdiction = jurisdiction.id;
          this.caseType = jurisdiction.currentCaseType.id
        }
      }
    });
    this.notifierSubscription = this.caseNotifier.caseView.subscribe((caseDetails) => {
      if (caseDetails) {
        this.jurisdiction = caseDetails?.case_type?.jurisdiction?.id;
        this.caseType = caseDetails?.case_type?.id;
      }
    });
  }

  public ngOnInit(): void {
    super.ngOnInit();
    this.judicialUserControl = new FormControl(this.caseField.value);
    // FormControl needs to be added to the main FormGroup so it can be picked up by the PageValidationService when
    // checking if the page is valid. FormGroup.setControl() is used here to ensure any existing JudicialUser
    // FormControl is replaced when the component is re-initialised, for example, if the user navigates away then
    // back to the page containing the JudicialUser field
    const validationGroup = this.parent instanceof FormGroup ? this.parent : this.formGroup;
    validationGroup.setControl(`${this.caseField.id}_judicialUserControl`, this.judicialUserControl);
    // Ensure that this FormControl has links to the JudicialUser case field and this component
    FieldsUtils.addCaseFieldAndComponentReferences(this.judicialUserControl, this.caseField, this);
    this.setupValidation();

    this.filteredJudicialUsers$ = this.judicialUserControl.valueChanges.pipe(
      tap(input => {
        this.showAutocomplete = false;
        if (typeof input === 'string') {
          this.judicialUserSelected = false;
        }
      }),
      debounceTime(300),
      // Need to check type of input because it changes to object (i.e. JudicialUser) when a value is selected from the
      // autocomplete panel, instead of string when a value is being typed in
      map(input => typeof input === 'string' ? input : input?.fullName),
      tap(searchTerm => {
        this.searchTerm = searchTerm;
        this.invalidSearchTerm = false;
      }),
      filter((searchTerm: string) => searchTerm && searchTerm.length > this.minSearchCharacters),
      switchMap((searchTerm: string) => this.filterJudicialUsers(searchTerm).pipe(
        tap((judicialUsers) => {
          this.showAutocomplete = true;
          this.noResults = !this.invalidSearchTerm && judicialUsers.length === 0;
        })
      ))
    );

    if (this.caseField.value?.personalCode) {
      this.loadJudicialUser(this.caseField.value.personalCode);
    }
  }

  public filterJudicialUsers(searchTerm: string): Observable<JudicialUserModel[]> {
    if (!this.caseType) {
      this.caseType = this.jurisdictionService.getSelectedJurisdiction()?.getValue()?.currentCaseType?.id;
    }
    // we need to identify the "base case type" for the service code, because services tend to create testing
    // case types that aren't present in ref data. Generally these are called <casetype>-<something>. There are no
    // real case types that include a hyphen in the name (I've checked the ref data),
    // so we can use this to identify the base case type
    // and strip off the suffix. This is a bit of a hack, but it works for now.
    if (this.caseType && this.caseType.includes('-')) {
      this.caseType = this.caseType.split('-')[0];
    }
    const serviceDetailsByName = () => this.caseFlagRefDataService.getHmctsServiceDetailsByServiceName(this.jurisdiction);
    const serviceDetails = this.caseFlagRefDataService.getHmctsServiceDetailsByCaseType(this.caseType).pipe(
      // If case-type lookup fails or has no service code, try the jurisdiction fallback once.
      catchError(() => of(null)),
      switchMap(details => {
        // A case type can have no service-code mapping. Keep the jurisdiction fallback for this case as well.
        return details?.[0]?.service_code ? of(details) : serviceDetailsByName();
      })
    );

    return serviceDetails.pipe(
      switchMap(details => {
        const serviceCode = details?.[0]?.service_code;
        if (!serviceCode) {
          this.invalidSearchTerm = true;
          return of([]);
        }

        return this.jurisdictionService.searchJudicialUsers(searchTerm, serviceCode).pipe(
          catchError(() => {
            this.invalidSearchTerm = true;
            return of([]);
          })
        );
      }),
      // Keep the valueChanges search stream alive when both reference lookups fail.
      catchError(() => {
        this.invalidSearchTerm = true;
        return of([]);
      })
    );
  }

  public loadJudicialUser(personalCode: string): void {
    if (personalCode) {
      this.hydrationSubscription?.unsubscribe();
      const control = this.judicialUserControl;
      const initialValue = control.value;
      const edit = control.valueChanges.pipe(filter(value => value !== initialValue));
      this.hydrationSubscription = this.jurisdictionService.searchJudicialUsersByPersonalCodes([personalCode]).pipe(
        take(1),
        takeUntil(edit)
      ).subscribe(judicialUsers => control.setValue(judicialUsers[0]));
    }
  }

  public displayJudicialUser(judicialUser?: JudicialUserModel): string | undefined {
    return judicialUser
      ? `${judicialUser.fullName ? judicialUser.fullName : ''}${judicialUser.emailId ? ` (${judicialUser.emailId})` : ''}`
      : undefined;
  }

  public onSelectionChange(event: MatAutocompleteSelectedEvent): void {
    this.hydrationSubscription?.unsubscribe();
    // The selected option value is a JudicialUserModel object instance; use this to update both the caseField
    // value and the values of the two FormControls for the idamId and personalCode properties of the JudicialUser
    // complex field type (these values will appear in the data payload for validation and submission)
    this.caseField.value = {
      idamId: event.option.value.idamId,
      personalCode: event.option.value.personalCode
    };
    this.complexGroup.get('idamId')?.setValue(this.caseField.value.idamId);
    this.complexGroup.get('personalCode')?.setValue(this.caseField.value.personalCode);
    this.judicialUserSelected = true;
  }

  // Preserve the Toolkit event type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public onBlur(event: any): void {
    if (this.autocompleteTrigger?.panelOpen) {
      return;
    }

    this.updateValueAfterBlur(event);
  }

  public onAutocompleteClosed(): void {
    this.updateValueAfterBlur({ relatedTarget: null });
  }

  private updateValueAfterBlur(event: { relatedTarget?: { role?: string } }): void {
    // If the user types into the JudicialUser field but doesn't select a value from the autocomplete list, reset the
    // FormControl value to null to ensure it fails validation (can check the event.relatedTarget property)
    if (event.relatedTarget?.role !== 'option' && !this.judicialUserSelected
      && typeof this.judicialUserControl.value === 'string') {
      // If relatedTarget.role is not "option", it means the user didn't select a value
      this.judicialUserControl.setValue(null);
    }

    if (!this.judicialUserControl.value) {
      // If the user deletes the field value, set the caseField value and the values of the two FormControls for
      // idamId and personalCode to null. This is to avoid judicial user data being present in the data payload
      // unintentionally
      this.caseField.value = null;
      this.complexGroup.get('idamId')?.setValue(null);
      this.complexGroup.get('personalCode')?.setValue(null);
    }
  }

  public setupValidation(): void {
    // Need to remove validators from the two FormControls, idamId and personalCode, for the JudicialUser complex
    // field type. This prevents these hidden fields being listed in an error message if there are validation errors
    this.complexGroup.get('idamId').clearValidators();
    this.complexGroup.get('personalCode').clearValidators();
    if (this.caseField.display_context === Constants.MANDATORY) {
      this.judicialUserControl.addValidators(Validators.required);
    }
    this.judicialUserControl.addValidators(control => typeof control.value === 'string' ? { required: true } : null);
    this.judicialUserControl.updateValueAndValidity();
  }

  public ngOnDestroy(): void {
    this.hydrationSubscription?.unsubscribe();
    this.jurisdictionSubscription?.unsubscribe();
    this.notifierSubscription?.unsubscribe();
  }
}
