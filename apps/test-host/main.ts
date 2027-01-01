import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { checkboxesBeCheckedValidator, dateValidator, radioGroupValidator } from '@hmcts/rpx-xui-core-lib/forms/validation';

@Component({
  selector: 'core-test-host',
  imports: [ReactiveFormsModule],
  templateUrl: './validation.html',
  styleUrl: './validation.css',
})
class ValidationGallery {
  readonly accessibilityDate = new FormGroup({
    day: new FormControl(''),
    month: new FormControl(''),
    year: new FormControl(''),
  }, dateValidator());
  readonly accessibilityRadio = new FormGroup({
    selected: new FormControl('', Validators.required),
  }, radioGroupValidator());
  readonly emptyRadio = new FormGroup({}, radioGroupValidator());
  readonly disabledRadio = new FormGroup({
    first: new FormControl(false, Validators.requiredTrue),
    second: new FormControl(false, Validators.requiredTrue),
  }, radioGroupValidator());
  readonly minimumCheckboxes = new FormGroup({
    first: new FormControl<boolean | string>(false),
    second: new FormControl(false),
    third: new FormControl(false),
  }, checkboxesBeCheckedValidator(2));
  readonly form = new FormGroup({
    firstName: new FormControl('Alex', Validators.required),
    lastName: new FormControl('Example', Validators.required),
    email: new FormControl('alex@example.test', [Validators.email, Validators.required]),
    roles: new FormGroup({
      'pui-case-manager': new FormControl<string | boolean>(''),
      'pui-user-manager': new FormControl<string | boolean>(''),
      'pui-organisation-manager': new FormControl<string | boolean>(''),
      'pui-finance-manager': new FormControl<string | boolean>(''),
    }, checkboxesBeCheckedValidator()),
  });
  submitted = false;

  setValidDate(): void {
    this.accessibilityDate.setValue({ day: '1', month: '1', year: '2026' });
  }

  disableRadioControls(): void {
    this.disabledRadio.controls.first.disable();
    this.disabledRadio.controls.second.disable();
  }

  setMalformedDate(): void {
    this.accessibilityDate.setValue({ day: 'not-a-day', month: '1', year: '2026' });
  }

  setCalendarInvalidDate(): void {
    this.accessibilityDate.setValue({ day: '31', month: '2', year: '2026' });
  }
}

const galleries: Array<{ matches: (path: string) => boolean; start: () => Promise<unknown> }> = [
  { matches: path => path === '/toolkit-field-controls', start: () => import('./toolkit-field-controls').then(({ startToolkitFieldControlsGallery }) => startToolkitFieldControlsGallery()) },
  { matches: path => path === '/public-field-routing', start: () => import('./public-field-routing').then(({ startPublicFieldRoutingGallery }) => startPublicFieldRoutingGallery()) },
  { matches: path => path === '/typed-fields', start: () => import('./typed-fields').then(({ startTypedFieldsGallery }) => startTypedFieldsGallery()) },
  { matches: path => path === '/collection-editor', start: () => import('./collection-editor').then(({ startCollectionEditorGallery }) => startCollectionEditorGallery()) },
  { matches: path => path === '/collection-permissions', start: () => import('./collection-permissions').then(({ startCollectionPermissionsGallery }) => startCollectionPermissionsGallery()) },
  { matches: path => path === '/reference-writers', start: () => import('./reference-writers').then(({ startReferenceWritersGallery }) => startReferenceWritersGallery()) },
  { matches: path => path === '/service-messages', start: () => import('./service-messages').then(({ startServiceMessagesGallery }) => startServiceMessagesGallery()) },
  { matches: path => path === '/commonlib-primitives', start: () => import('./commonlib-primitives').then(({ startCommonLibPrimitivesGallery }) => startCommonLibPrimitivesGallery()) },
  { matches: path => path === '/hmcts-shell', start: () => import('./hmcts-shell').then(({ startHmctsShellGallery }) => startHmctsShellGallery()) },
  { matches: path => path === '/toolkit-tabs', start: () => import('./toolkit-tabs').then(({ startToolkitTabsGallery }) => startToolkitTabsGallery()) },
  { matches: path => path === '/toolkit-shell-entries', start: () => import('./toolkit-shell-entries').then(({ startToolkitShellEntriesGallery }) => startToolkitShellEntriesGallery()) },
  { matches: path => path === '/commonlib-shell' || path === '/commonlib-shell-no-back', start: () => import('./commonlib-shell').then(({ startCommonlibShellGallery }) => startCommonlibShellGallery()) },
  { matches: path => path === '/commonlib-checkbox', start: () => import('./commonlib-checkbox').then(({ startCommonlibCheckboxGallery }) => startCommonlibCheckboxGallery()) },
  { matches: path => path === '/runtime-services', start: () => import('./runtime-services').then(({ startRuntimeServicesGallery }) => startRuntimeServicesGallery()) },
  { matches: path => path === '/reference-data-contracts', start: () => import('./reference-data-contracts').then(({ startReferenceDataContractsGallery }) => startReferenceDataContractsGallery()) },
  { matches: path => path === '/common-task-contracts', start: () => import('./common-task-contracts').then(({ startCommonTaskContractsGallery }) => startCommonTaskContractsGallery()) },
  { matches: path => path === '/page-wrapper', start: () => import('./page-wrapper').then(({ startPageWrapperGallery }) => startPageWrapperGallery()) },
  { matches: path => path === '/hmcts-main-wrapper', start: () => import('./hmcts-main-wrapper').then(({ startHmctsMainWrapperGallery }) => startHmctsMainWrapperGallery()) },
  { matches: path => path === '/hmcts-primary-navigation', start: () => import('./hmcts-primary-navigation').then(({ startHmctsPrimaryNavigationGallery }) => startHmctsPrimaryNavigationGallery()) },
  { matches: path => path === '/terms-confirmation', start: () => import('./terms-confirmation').then(({ startTermsConfirmationGallery }) => startTermsConfirmationGallery()) },
  { matches: path => path === '/invitation', start: () => import('./invitation').then(({ startInvitationGallery }) => startInvitationGallery()) },
  { matches: path => path === '/user-list' || /^\/coverage\/users\/user-\d+$/.test(path), start: () => import('./user-list').then(({ startUserListGallery }) => startUserListGallery()) },
  { matches: path => path === '/user-select-parity', start: () => import('./user-select-parity').then(({ startUserSelectParityGallery }) => startUserSelectParityGallery()) },
  { matches: path => path === '/user-details', start: () => import('./user-details').then(({ startUserDetailsGallery }) => startUserDetailsGallery()) },
  { matches: path => path === '/case-list', start: () => import('./case-list').then(({ startCaseListGallery }) => startCaseListGallery()) },
  { matches: path => path === '/query-qualification', start: () => import('./query-qualification').then(({ startQualificationGallery }) => startQualificationGallery()) },
  { matches: path => path === '/query-details', start: () => import('./query-details').then(({ startQueryDetailsGallery }) => startQueryDetailsGallery()) },
  { matches: path => path === '/query-management-wrapper', start: () => import('./query-details').then(({ startQueryManagementGallery }) => startQueryManagementGallery()) },
  { matches: path => path === '/query-writer', start: () => import('./query-writer').then(({ startQueryWriterGallery }) => startQueryWriterGallery()) },
  { matches: path => path === '/search-results', start: () => import('./search-results').then(({ startSearchResultsGallery }) => startSearchResultsGallery()) },
  { matches: path => path === '/create-case-filters', start: () => import('./create-case-filters').then(({ startCreateCaseFiltersGallery }) => startCreateCaseFiltersGallery()) },
  { matches: path => path === '/search-filters', start: () => import('./search-filters').then(({ startSearchFiltersGallery }) => startSearchFiltersGallery()) },
  { matches: path => path === '/workbasket-filters', start: () => import('./workbasket-filters').then(({ startWorkbasketFiltersGallery }) => startWorkbasketFiltersGallery()) },
  { matches: path => path === '/pagination', start: () => import('./pagination').then(({ startPaginationGallery }) => startPaginationGallery()) },
  { matches: path => path === '/address', start: () => import('./address').then(({ startAddressGallery }) => startAddressGallery()) },
  { matches: path => path === '/task-lookups', start: () => import('./task-lookups').then(({ startTaskLookupsGallery }) => startTaskLookupsGallery()) },
  { matches: path => path === '/selected-cases', start: () => import('./selected-cases').then(({ startSelectedCasesGallery }) => startSelectedCasesGallery()) },
  { matches: path => path === '/share-case' || path === '/confirmation', start: () => import('./share-case').then(({ startShareCaseGallery }) => startShareCaseGallery()) },
  { matches: path => path === '/reuse-person', start: () => import('./reuse-person').then(({ startReusePersonHost }) => startReusePersonHost()) },
  { matches: path => path === '/find-person', start: () => import('./find-person').then(({ startFindPersonGallery }) => startFindPersonGallery()) },
  { matches: path => path === '/checkbox-list', start: () => import('./checkbox-list').then(({ startCheckboxListGallery }) => startCheckboxListGallery()) },
  { matches: path => path === '/gov-date', start: () => import('./gov-date').then(({ startGovDateGallery }) => startGovDateGallery()) },
  { matches: path => path === '/gov-controls', start: () => import('./gov-controls').then(({ startGovControlsGallery }) => startGovControlsGallery()) },
  { matches: path => path === '/gov-controls-parity', start: () => import('./gov-controls-parity').then(({ startGovControlsParityGallery }) => startGovControlsParityGallery()) },
  { matches: path => path === '/coverage/form-controls', start: () => import('./form-controls').then(({ startFormControlsGallery }) => startFormControlsGallery()) },
  { matches: path => path === '/gov-input', start: () => import('./gov-input').then(({ startGovInputGallery }) => startGovInputGallery()) },
  { matches: path => path === '/terms-display', start: () => import('./terms-display').then(({ startTermsDisplayGallery }) => startTermsDisplayGallery()) },
  { matches: path => path === '/generic-filter', start: () => import('./generic-filter').then(({ startGenericFilterGallery }) => startGenericFilterGallery()) },
  { matches: path => path === '/filter-renderers', start: () => import('./filter-renderers').then(({ startFilterRenderersGallery }) => startFilterRenderersGallery()) },
  { matches: path => path === '/service-selection', start: () => import('./service-selection').then(({ startServiceSelectionGallery }) => startServiceSelectionGallery()) },
  { matches: path => path === '/search-location', start: () => import('./search-location').then(({ startSearchLocationGallery }) => startSearchLocationGallery()) },
  { matches: path => path === '/hearing-lookups', start: () => import('./hearing-lookups').then(({ startHearingLookupsGallery }) => startHearingLookupsGallery()) },
  { matches: path => path === '/session-error', start: () => import('./session-error').then(({ startSessionErrorGallery }) => startSessionErrorGallery()) },
  { matches: path => path === '/editor-date', start: () => import('./editor-date').then(({ startEditorDateGallery }) => startEditorDateGallery()) },
  { matches: path => path === '/editor-date-time', start: () => import('./editor-date-time').then(({ startEditorDateTimeGallery }) => startEditorDateTimeGallery()) },
  { matches: path => path === '/window', start: () => import('./window').then(({ startWindowGallery }) => startWindowGallery()) },
  { matches: path => path.startsWith('/session-storage'), start: () => import('./session-storage').then(({ startSessionStorageGallery }) => startSessionStorageGallery()) },
  { matches: path => path === '/cookie-banner' || path === '/cookies', start: () => import('./cookie-banner').then(({ startCookieBannerGallery }) => startCookieBannerGallery()) },
  { matches: path => path.startsWith('/cookie'), start: () => import('./cookie').then(({ startCookieGallery }) => startCookieGallery()) },
  { matches: path => path === '/feature-toggle', start: () => import('./feature-toggle').then(({ startFeatureToggleGallery }) => startFeatureToggleGallery()) },
  { matches: path => path.startsWith('/feature-toggle-guard'), start: () => import('./feature-toggle-guard').then(({ startFeatureToggleGuardGallery }) => startFeatureToggleGuardGallery()) },
  { matches: path => path.startsWith('/role-guard'), start: () => import('./role-guard').then(({ startRoleGuardGallery }) => startRoleGuardGallery()) },
  { matches: path => path === '/primitives', start: () => import('./primitives').then(({ startPrimitivesGallery }) => startPrimitivesGallery()) },
  { matches: path => path === '/session-dialog', start: () => import('./session-dialog').then(({ startSessionDialogGallery }) => startSessionDialogGallery()) },
  { matches: path => path === '/accessibility', start: () => import('./accessibility').then(({ startAccessibilityGallery }) => startAccessibilityGallery()) },
  { matches: path => path === '/due-date', start: () => import('./due-date').then(({ startDueDateGallery }) => startDueDateGallery()) },
  { matches: path => path === '/case-reference', start: () => import('./case-reference').then(({ startCaseReferenceGallery }) => startCaseReferenceGallery()) },
  { matches: path => path === '/contact', start: () => import('./contact').then(({ startContactGallery }) => startContactGallery()) },
  { matches: path => path === '/service-transitions', start: () => import('./service-transitions').then(({ startServiceTransitionsGallery }) => startServiceTransitionsGallery()) },
  { matches: path => path === '/spinner', start: () => import('./spinner').then(({ startSpinnerGallery }) => startSpinnerGallery()) },
  { matches: path => path === '/translation', start: () => import('./translation').then(({ startTranslationGallery }) => startTranslationGallery()) },
];

const gallery = galleries.find(({ matches }) => matches(window.location.pathname));
const application = gallery ? gallery.start() : bootstrapApplication(ValidationGallery);
application.catch((error: unknown) => console.error(error));
