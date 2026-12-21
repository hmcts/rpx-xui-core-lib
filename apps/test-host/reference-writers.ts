import { JsonPipe } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { Component, Injectable, NgModule } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { AbstractAppConfig, AuthService, CaseField, CaseNotifier, HttpErrorService, HttpService, LoadingService, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  AddressModel, AddressesService, CaseFieldService, CaseFlagRefdataService,
  PaletteModule
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import {
  CaseworkerService, FieldTypeSanitiser, FormValueService, JudicialUserModel,
  JurisdictionService, OrganisationConverter, OrganisationService, OrganisationVm, WindowService, provideCoreMarkdown
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

const choices = () => [{ code: 'a', label: 'Alpha' }, { code: 'b', label: 'Beta' }, { code: 'c', label: 'Cymru' }];

function textField(id: string, label = id): CaseField {
  return Object.assign(new CaseField(), { id, label, display_context: 'OPTIONAL',
    field_type: { id: 'Text', type: 'Text' } });
}

function dynamicField(id: string, type: 'DynamicList' | 'DynamicRadioList' | 'DynamicMultiSelectList', label: string): CaseField {
  return Object.assign(new CaseField(), { id, label, display_context: 'OPTIONAL', value: null,
    field_type: { id: type, type }, list_items: [],
    formatted_value: { value: type === 'DynamicMultiSelectList' ? [choices()[1]] : choices()[1], list_items: choices() }
  });
}

function personField(id: string, type: 'StaffUser' | 'JudicialUser', label: string): CaseField {
  return Object.assign(new CaseField(), { id, label, display_context: 'OPTIONAL', value: null,
    display_context_parameter: '#ARGUMENT(CATEGORY-ADMIN)',
    field_type: { id: type, type: 'Complex', complex_fields: [
      textField('idamId'), ...(type === 'JudicialUser' ? [textField('personalCode')] : [])
    ] }
  });
}

function addressField(id: 'home' | 'international', type: 'AddressUK' | 'AddressGlobalUK', label: string): CaseField {
  return Object.assign(new CaseField(), { id, label, display_context: 'OPTIONAL', value: null,
    field_type: { id: type, type: 'Complex', complex_fields: [
      textField('AddressLine1', 'Address line 1'), textField('AddressLine2', 'Address line 2'),
      textField('AddressLine3', 'Address line 3'), textField('PostTown', 'Town or city'),
      textField('County'), textField('PostCode', 'Postcode'), textField('Country')
    ] }
  });
}

// These are explicit local service boundaries, not replacements for Core widgets or HTTP-contract tests.
@Injectable()
class ReferenceWriterFixtures {
  readonly selectedJurisdiction = new BehaviorSubject({ id: 'CIVIL', currentCaseType: { id: 'CIVIL-GALLERY' } });
  readonly organisationMode = new URLSearchParams(window.location.search).get('organisation');
  readonly mixedStaffSearch = new URLSearchParams(window.location.search).has('mixed-staff');
  readonly postcodeFailureMode = new URLSearchParams(window.location.search).has('postcode-503');
  readonly mandatoryAddress = new BehaviorSubject(false);
  readonly caseView = of(null);
  readonly staff = [
    { idamId: 'staff-one', displayName: 'Alex Example', emailId: 'alex@example.invalid' },
    { idamId: 'staff-two', displayName: 'Sam Example', emailId: 'sam@example.invalid' }
  ];
  readonly judicial: JudicialUserModel[] = [{
    idamId: 'judge-one', personalCode: 'JUDGE-ONE', fullName: 'Judge Taylor', knownAs: 'Taylor',
    emailId: 'judge@example.invalid', isJudge: 'Y', isMagistrate: 'N', isPanelMember: 'N', surname: 'Taylor', title: 'Judge'
  }];
  lastPostcode = '';
  readonly requestedPostcodes: string[] = [];

  getSelectedJurisdiction() { return this.selectedJurisdiction; }
  getHmctsServiceDetailsByCaseType() { return of([{ service_code: 'AAA', ccd_service_name: 'Civil Service' }]); }
  getHmctsServiceDetailsByServiceName() { return of([{ service_code: 'AAA', ccd_service_name: 'Civil Service' }]); }
  searchStaffUsers(services: string[], term: string, categories: string[]) {
    if (!this.mixedStaffSearch) {
      return of(this.staff);
    }
    const matchesFixtureSearch = services.length === 1 && services[0] === 'Civil Service'
      && term.toLowerCase() === 'alex' && categories.length === 1 && categories[0] === 'ADMIN';
    return of(matchesFixtureSearch
      ? [{ idamId: 'shared-user', displayName: 'Alex Staff', emailId: 'alex.staff@example.invalid' }]
      : []);
  }
  getUserByIdamId() { return of(null); }
  getJudicialUserByIdamId() { return of(null); }
  searchJudicialUsersByPersonalCodes() { return of(this.judicial); }
  searchJudicialUsers(term: string, serviceCode: string) {
    if (this.mixedStaffSearch) {
      const matchesFixtureSearch = term.toLowerCase() === 'alex' && serviceCode === 'AAA';
      return of(matchesFixtureSearch ? [
        {
          ...this.judicial[0], idamId: 'shared-user', personalCode: 'J001', fullName: 'Alex Judicial',
          knownAs: 'Alex', surname: 'Judicial', emailId: 'alex.judicial@example.invalid'
        },
        {
          ...this.judicial[0], idamId: 'judge-user', personalCode: 'J002', fullName: 'Alex Judge',
          knownAs: 'Alex', surname: 'Judge', emailId: 'alex.judge@example.invalid'
        }
      ] : []);
    }
    return term.toLowerCase() === 'unavailable'
      ? throwError(() => new Error('Synthetic local judicial lookup failure'))
      : of(this.judicial);
  }
  getActiveOrganisations() {
    const catalogue: OrganisationVm[] = [
      {
        organisationIdentifier: 'ORG-A', name: 'Alpha Legal', addressLine1: '10 Example Street',
        addressLine2: '', addressLine3: '', townCity: 'London', county: '', country: 'UK', postCode: 'SW1A 1AA'
      },
      {
        organisationIdentifier: 'ORG-B', name: 'Beta Legal', addressLine1: '20 Sample Road',
        addressLine2: '', addressLine3: '', townCity: 'Leeds', county: '', country: 'UK', postCode: 'LS1 1AA'
      }
    ];
    return of(this.organisationMode === 'unavailable' ? [] : catalogue);
  }
  getMandatoryError() { return this.mandatoryAddress.asObservable(); }
  getAddressesForPostcode(postcode: string) {
    this.lastPostcode = postcode;
    this.requestedPostcodes.push(postcode);
    return of(postcode === 'SW1A2AA' ? [] : [Object.assign(new AddressModel(), {
      AddressLine1: '10 Test Street', PostTown: 'Caerdydd', PostCode: 'SW1A 1AA', Country: 'United Kingdom'
    })]);
  }
}

@Component({
  selector: 'reference-organisation-writer',
  imports: [JsonPipe, PaletteModule],
  providers: [
    OrganisationConverter,
    { provide: OrganisationService, useExisting: ReferenceWriterFixtures },
    { provide: WindowService, useValue: { getSessionStorage: () => 'null' } satisfies Pick<WindowService, 'getSessionStorage'> }
  ],
  template: `<section aria-label="Organisation writer">
    <ccd-write-organisation-field [caseField]="field" [formGroup]="form" />
    <button type="button" (click)="capture()">Capture organisation</button>
    <pre data-testid="reference-writer-organisation">{{ snapshot | json }}</pre>
  </section>`
})
class ReferenceOrganisationWriter {
  readonly form = new FormGroup({});
  readonly field = Object.assign(new CaseField(), {
    id: 'writer-org', label: 'Organisation', display_context: 'MANDATORY',
    value: null,
    field_type: {
      id: 'Organisation', type: 'Complex', complex_fields: [textField('OrganisationID'), textField('OrganisationName')]
    }
  });
  snapshot: unknown = null;

  capture(): void {
    this.snapshot = this.form.getRawValue();
  }
}

@Component({
  selector: 'core-test-host',
  standalone: false,
  template: `<main>
    <h1>Reference-backed case writers</h1>
    <p>These real Core writers use synthetic local reference data. Submission below shows the form payload; it does not send a case.</p>
    <form [formGroup]="form" (ngSubmit)="submit()">
      <label for="reference-writer-note">Unrelated note</label>
      <input id="reference-writer-note" type="text" formControlName="safe" />

      <section aria-labelledby="dynamic-writers-heading">
        <h2 id="dynamic-writers-heading">Dynamic choices</h2>
        <ccd-field-write [caseField]="dropdown" [caseFields]="fields" [formGroup]="form" idPrefix="reference_" />
        <ccd-field-write [caseField]="radio" [caseFields]="fields" [formGroup]="form" idPrefix="reference_" />
        <ccd-field-write [caseField]="multi" [caseFields]="fields" [formGroup]="form" idPrefix="reference_" />
      </section>
      <section aria-labelledby="staff-writer-heading">
        <h2 id="staff-writer-heading">Staff writer</h2>
        <ccd-field-write [caseField]="staff" [caseFields]="fields" [formGroup]="form" idPrefix="reference_" />
      </section>
      <section aria-labelledby="judicial-writer-heading">
        <h2 id="judicial-writer-heading">Judicial writer</h2>
        <p>Search for “unavailable” to exercise a local lookup failure, then search for “Taylor” to recover.</p>
        <ccd-field-write [caseField]="judicial" [caseFields]="fields" [formGroup]="form" idPrefix="reference_" />
      </section>
      <section aria-labelledby="address-writer-heading">
        <h2 id="address-writer-heading">Address writer</h2>
        <ccd-field-write [caseField]="home" [caseFields]="fields" [formGroup]="form" idPrefix="reference_" />
        <output data-testid="reference-writer-postcode">{{ fixture.lastPostcode }}</output>
        <output data-testid="reference-writer-requests">{{ fixture.requestedPostcodes | json }}</output>
        @if (fixture.postcodeFailureMode) {
          <output data-testid="reference-writer-home-value">{{ home.value | json }}</output>
        }
        <ccd-field-write [caseField]="international" [caseFields]="fields" [formGroup]="form" idPrefix="reference_international_" />
      </section>
      <button type="submit">Show submission</button>
    </form>
    @if (showCaseLink) {
      <section aria-label="Case reference writer">
        <ccd-write-case-link-field [caseField]="caseLink" [formGroup]="caseLinkForm" />
        <button type="button" (click)="captureCaseLink()">Capture case reference</button>
        <pre data-testid="reference-writer-case-link">{{ caseLinkSnapshot | json }}</pre>
      </section>
    }
    @if (fixture.organisationMode === 'available' || fixture.organisationMode === 'unavailable') {
      <reference-organisation-writer />
    }
    <h2>Submission payload</h2>
    <pre data-testid="reference-writer-submission">{{ submission | json }}</pre>
    @if (observedIdentityControl) {
      <output data-testid="reference-writer-identity-status">{{ submittedIdentityStatus }}</output>
    }
  </main>`
})
class ReferenceWritersGallery {
  readonly dropdown = dynamicField('choice', 'DynamicList', 'Restored dropdown');
  readonly radio = dynamicField('direction', 'DynamicRadioList', 'Restored radio');
  readonly multi = dynamicField('choices', 'DynamicMultiSelectList', 'Restored checkboxes');
  readonly staff = personField('staff', 'StaffUser', 'Assigned staff');
  readonly judicial = personField('judicial', 'JudicialUser', 'Assigned judicial user');
  readonly home = addressField('home', 'AddressUK', 'Home address');
  readonly international = addressField('international', 'AddressGlobalUK', 'International address');
  readonly fields = [this.dropdown, this.radio, this.multi, this.staff, this.judicial, this.home, this.international, textField('safe')];
  readonly form = new FormGroup({ safe: new FormControl('Keep this note') });
  readonly showCaseLink = new URLSearchParams(window.location.search).has('case-link');
  readonly caseLinkForm = new FormGroup({});
  readonly caseLink = Object.assign(new CaseField(), {
    id: 'writer-link', label: 'Related case reference', display_context: 'MANDATORY',
    value: null,
    field_type: { id: 'CaseLink', type: 'Complex', complex_fields: [textField('CaseReference')] }
  });
  caseLinkSnapshot: { payload: unknown; valid: boolean } | null = null;
  submission: object | null = null;
  observedIdentityControl: string | null = null;
  submittedIdentityStatus: string | null = null;

  constructor(readonly fixture: ReferenceWriterFixtures) {
    const query = new URLSearchParams(window.location.search);
    if (fixture.mixedStaffSearch) {
      this.staff.display_context = 'MANDATORY';
      this.observedIdentityControl = 'staff_staffUserControl';
      this.staff.display_context_parameter = '#ARGUMENT(CATEGORY-ADMIN,CATEGORY-JUDICIAL)';
    }
    if (query.has('mandatory-judicial')) {
      this.judicial.display_context = 'MANDATORY';
      this.observedIdentityControl = 'judicial_judicialUserControl';
    }
    if (query.has('saved-judicial')) {
      this.judicial.value = { idamId: 'judge-one', personalCode: 'JUDGE-ONE' };
    }
  }

  captureCaseLink(): void {
    this.caseLinkSnapshot = { payload: this.caseLinkForm.getRawValue(), valid: this.caseLinkForm.valid };
  }

  submit(): void {
    if (this.observedIdentityControl) {
      this.submittedIdentityStatus = this.form.get(this.observedIdentityControl)?.status ?? null;
    }
    const service = new FormValueService(new FieldTypeSanitiser());
    const data = structuredClone(this.form.getRawValue());
    service.sanitiseDynamicLists(this.fields, { data });
    this.submission = service.sanitise(data);
    service.clearNonCaseFields(this.submission, this.fields);
  }
}

@NgModule({
  imports: [BrowserModule, JsonPipe, ReactiveFormsModule, NoopAnimationsModule,
    PaletteModule, ReferenceOrganisationWriter, StoreModule.forRoot({}), EffectsModule.forRoot([]),
    RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false })],
  declarations: [ReferenceWritersGallery],
  providers: [provideRouter([], withDisabledInitialNavigation()), provideHttpClient(), provideCoreMarkdown(),
    SessionStorageService, CaseFieldService, ReferenceWriterFixtures,
    { provide: AbstractAppConfig, useValue: {
      getPostcodeLookupUrl: () => '/external/addresses?postcode=${postcode}',
      getLoginUrl: () => '', getOAuth2ClientId: () => ''
    } },
    AuthService, HttpErrorService, HttpService, LoadingService,
    { provide: CaseNotifier, useExisting: ReferenceWriterFixtures },
    { provide: JurisdictionService, useExisting: ReferenceWriterFixtures },
    { provide: CaseworkerService, useExisting: ReferenceWriterFixtures },
    { provide: CaseFlagRefdataService, useExisting: ReferenceWriterFixtures },
    { provide: AddressesService, useFactory: (fixtures: ReferenceWriterFixtures, http: HttpService, config: AbstractAppConfig) =>
      fixtures.postcodeFailureMode ? new AddressesService(http, config) : fixtures,
    deps: [ReferenceWriterFixtures, HttpService, AbstractAppConfig] }],
  bootstrap: [ReferenceWritersGallery]
})
class ReferenceWritersGalleryModule {}

export function startReferenceWritersGallery() {
  return platformBrowser().bootstrapModule(ReferenceWritersGalleryModule);
}
