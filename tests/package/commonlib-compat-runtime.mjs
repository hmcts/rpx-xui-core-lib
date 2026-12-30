import assert from 'node:assert/strict';
import '@angular/compiler';
import { COMMON_COMPONENTS, GOV_UI_COMPONENTS } from '@hmcts/rpx-xui-core-lib/commonlib';

const expectedCommonNames = [
  'ExuiPageWrapperComponent', 'TermsAndConditionsComponent', 'TcDisplayHtmlComponent', 'TcDisplayPlainComponent',
  'TcConfirmComponent', 'ContactDetailsComponent', 'FeatureToggleDirective', 'LetDirective', 'SafeHtmlDirective',
  'HmctsSessionDialogComponent', 'UserListComponent', 'UserDetailsComponent', 'InviteUserPermissionComponent',
  'InviteUserFormComponent', 'ShareCaseComponent', 'ShareCaseConfirmComponent', 'SelectedCaseListComponent',
  'SelectedCaseComponent', 'SelectedCaseConfirmComponent', 'UserSelectComponent', 'TabComponent',
  'AccessibilityComponent', 'DueDateComponent', 'CheckboxListComponent', 'ServiceMessageComponent',
  'ServiceMessagesComponent', 'LoadingSpinnerComponent', 'GenericFilterComponent', 'CookieBannerComponent',
  'FindPersonComponent', 'SearchJudicialsComponent', 'FindLocationComponent', 'FindTaskNameComponent',
  'SearchLocationComponent', 'FindServiceComponent', 'SearchServiceComponent', 'FindWorkTypeComponent',
  'SearchWorkTypeComponent', 'SearchVenueComponent', 'PaginationComponent', 'WriteAddressFieldComponent',
  'WriteAddressInputsComponent',
];

const expectedGovUiNames = [
  'HmctsIdentityBarComponent', 'HmctsPaginationComponent', 'HmctsSubNavigationComponent',
  'HmctsPrimaryNavigationComponent', 'HmctsErrorSummaryComponent', 'HmctsMainWrapperComponent',
  'HmctsBannerComponent', 'GovukTableComponent', 'GovUkInputComponent', 'GovUkCheckboxComponent',
  'GovUkFormGroupWrapperComponent', 'GovUkLabelComponent', 'GovUkErrorMessageComponent',
  'GovUkFieldsetComponent', 'GovUkDateComponent', 'GovUkCheckboxesComponent', 'GovUkRadioComponent',
  'GovUkRadiosComponent', 'GovUkSelectComponent', 'GovUkTextareaComponent', 'GovUkFileUploadComponent',
  'RemoveHostDirective',
];

function assertComponentList(actual, expected, name) {
  assert.ok(Array.isArray(actual), `${name} must be an array at runtime`);
  assert.deepEqual(actual.map((component) => component?.name), expected, `${name} must preserve runtime names and order`);
  assert.ok(actual.every((component) => typeof component === 'function'), `${name} must contain component/directive classes`);
}

assertComponentList(COMMON_COMPONENTS, expectedCommonNames, 'COMMON_COMPONENTS');
assertComponentList(GOV_UI_COMPONENTS, expectedGovUiNames, 'GOV_UI_COMPONENTS');
