import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatInputModule } from '@angular/material/input';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterModule } from '@angular/router';
import { NgxPaginationModule, PaginatePipe } from 'ngx-pagination';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { windowProvider, windowToken } from '@hmcts/rpx-xui-core-lib/browser/window';
import { AccessibilityComponent, AccessibilityModule } from '@hmcts/rpx-xui-core-lib/ui/accessibility';
import { CheckboxListComponent, CheckboxListModule } from '@hmcts/rpx-xui-core-lib/ui/checkbox-list';
import { ContactDetailsComponent, ContactDetailsModule } from '@hmcts/rpx-xui-core-lib/ui/contact-details';
import { CookieBannerComponent, CookieBannerModule } from '@hmcts/rpx-xui-core-lib/ui/cookie-banner';
import { DueDateComponent, DueDateModule } from '@hmcts/rpx-xui-core-lib/ui/due-date';
import { ExuiPageWrapperComponent, PageWrapperModule } from '@hmcts/rpx-xui-core-lib/ui/page-wrapper';
import { FeatureToggleDirective, FeatureToggleModule } from '@hmcts/rpx-xui-core-lib/ui/feature-toggle-directive';
import { LetDirective, LetModule } from '@hmcts/rpx-xui-core-lib/ui/let';
import { SafeHtmlDirective, SafeHtmlModule } from '@hmcts/rpx-xui-core-lib/ui/safe-html';
import { HmctsSessionDialogComponent, SessionDialogModule } from '@hmcts/rpx-xui-core-lib/ui/session-dialog';
import { UserListComponent, UserListModule } from '@hmcts/rpx-xui-core-lib/ui/user-list';
import { UserDetailsComponent, UserDetailsModule } from '@hmcts/rpx-xui-core-lib/ui/user-details';
import {
  InviteUserFormComponent,
  InviteUserPermissionComponent,
  InvitationModule
} from '@hmcts/rpx-xui-core-lib/ui/invitation';
import {
  ShareCaseComponent,
  ShareCaseConfirmComponent,
  ShareCaseModule,
  UserSelectComponent
} from '@hmcts/rpx-xui-core-lib/case/share-case';
import {
  SelectedCaseComponent,
  SelectedCaseConfirmComponent,
  SelectedCaseListComponent,
  SelectedCaseModule
} from '@hmcts/rpx-xui-core-lib/case/selected-case';
import { TabComponent, TabsModule } from '@hmcts/rpx-xui-core-lib/ui/tabs';
import { CapitalizeModule } from '@hmcts/rpx-xui-core-lib/ui/capitalize';
import {
  ServiceMessageComponent,
  ServiceMessagesComponent,
  ServiceMessagesModule
} from '@hmcts/rpx-xui-core-lib/ui/service-messages';
import { LoadingSpinnerComponent, LoadingSpinnerModule } from '@hmcts/rpx-xui-core-lib/ui/loading-spinner';
import { GenericFilterComponent, GenericFilterModule } from '@hmcts/rpx-xui-core-lib/ui/generic-filter';
import { FindPersonComponent, FindPersonModule } from '@hmcts/rpx-xui-core-lib/ui/find-person';
import { SearchJudicialsComponent, SearchJudicialsModule } from '@hmcts/rpx-xui-core-lib/ui/search-judicials';
import { FindLocationComponent, FindLocationModule } from '@hmcts/rpx-xui-core-lib/ui/find-location';
import { FindTaskNameComponent, FindTaskNameModule } from '@hmcts/rpx-xui-core-lib/ui/find-task-name';
import { SearchLocationComponent, SearchLocationModule } from '@hmcts/rpx-xui-core-lib/ui/search-location';
import { FindServiceComponent, FindServiceModule } from '@hmcts/rpx-xui-core-lib/ui/find-service';
import { SearchServiceComponent, SearchServiceModule } from '@hmcts/rpx-xui-core-lib/ui/search-service';
import { FindWorkTypeComponent, FindWorkTypeModule } from '@hmcts/rpx-xui-core-lib/ui/find-work-type';
import { SearchWorkTypeComponent, SearchWorkTypeModule } from '@hmcts/rpx-xui-core-lib/ui/search-work-type';
import { SearchVenueComponent, SearchVenueModule } from '@hmcts/rpx-xui-core-lib/ui/search-venue';
import { PaginationComponent, PaginationModule } from '@hmcts/rpx-xui-core-lib/ui/pagination';
import {
  WriteAddressFieldComponent,
  WriteAddressInputsComponent,
  WriteAddressModule
} from '@hmcts/rpx-xui-core-lib/ui/address';
import {
  GovInputModule,
  GovUkErrorMessageComponent,
  GovUkInputComponent,
  GovUkLabelComponent
} from '@hmcts/rpx-xui-core-lib/ui/gov-input';
import { GovCheckboxModule, GovUkCheckboxComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-checkbox';
import {
  FormGroupModule,
  GovUkFieldsetComponent,
  GovUkFormGroupWrapperComponent,
  RemoveHostDirective
} from '@hmcts/rpx-xui-core-lib/ui/form-group';
import { GovCheckboxesModule, GovUkCheckboxesComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-checkboxes';
import { GovDateModule, GovUkDateComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-date';
import { GovFileUploadModule, GovUkFileUploadComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-file-upload';
import { FormLabelModule } from '@hmcts/rpx-xui-core-lib/ui/form-label';
import { GovRadioModule, GovUkRadioComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-radio';
import { GovRadiosModule, GovUkRadiosComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-radios';
import { GovSelectModule, GovUkSelectComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-select';
import { GovukTableComponent, GovukTableModule } from '@hmcts/rpx-xui-core-lib/ui/gov-uk-table';
import { GovTextareaModule, GovUkTextareaComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-textarea';
import { BannerModule, HmctsBannerComponent } from '@hmcts/rpx-xui-core-lib/ui/banner';
import { HmctsErrorSummaryComponent, HmctsErrorSummaryModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-error-summary';
import { HmctsIdentityBarComponent, HmctsIdentityBarModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-identity-bar';
import { HmctsMainWrapperComponent, HmctsMainWrapperModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-main-wrapper';
import { HmctsPaginationComponent, HmctsPaginationModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-pagination';
import {
  HmctsPrimaryNavigationComponent,
  HmctsPrimaryNavigationModule
} from '@hmcts/rpx-xui-core-lib/ui/hmcts-primary-navigation';
import { HmctsSubNavigationComponent, HmctsSubNavigationModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-sub-navigation';
import { TermsConfirmationModule, TcConfirmComponent } from '@hmcts/rpx-xui-core-lib/terms/confirmation';
import {
  TcDisplayHtmlComponent,
  TcDisplayPlainComponent,
  TermsAndConditionsComponent,
  TermsDisplayModule
} from '@hmcts/rpx-xui-core-lib/terms/display';

/**
 * Legacy component-list export for CommonLib compatibility. Use ExuiCommonLibModule or leaf modules for app setup;
 * do not redeclare classes already owned by those modules. This list is not the complete module surface.
 */
export const COMMON_COMPONENTS: (
  typeof TermsAndConditionsComponent
  | typeof TcDisplayHtmlComponent
  | typeof FeatureToggleDirective
  | typeof LetDirective
  | typeof SafeHtmlDirective
  | typeof ShareCaseComponent
  | typeof ShareCaseConfirmComponent
  | typeof SelectedCaseListComponent
  | typeof SelectedCaseComponent
  | typeof SelectedCaseConfirmComponent
  | typeof DueDateComponent
  | typeof CheckboxListComponent
  | typeof ServiceMessageComponent
  | typeof ServiceMessagesComponent
  | typeof LoadingSpinnerComponent
  | typeof GenericFilterComponent
  | typeof CookieBannerComponent
  | typeof FindPersonComponent
  | typeof SearchJudicialsComponent
  | typeof FindTaskNameComponent
  | typeof SearchLocationComponent
  | typeof SearchServiceComponent
  | typeof SearchWorkTypeComponent
  | typeof SearchVenueComponent
  | typeof WriteAddressFieldComponent
)[] = [
  ExuiPageWrapperComponent,
  TermsAndConditionsComponent,
  TcDisplayHtmlComponent,
  TcDisplayPlainComponent,
  TcConfirmComponent,
  ContactDetailsComponent,
  FeatureToggleDirective,
  LetDirective,
  SafeHtmlDirective,
  HmctsSessionDialogComponent,
  UserListComponent,
  UserDetailsComponent,
  InviteUserPermissionComponent,
  InviteUserFormComponent,
  ShareCaseComponent,
  ShareCaseConfirmComponent,
  SelectedCaseListComponent,
  SelectedCaseComponent,
  SelectedCaseConfirmComponent,
  UserSelectComponent,
  TabComponent,
  AccessibilityComponent,
  DueDateComponent,
  CheckboxListComponent,
  ServiceMessageComponent,
  ServiceMessagesComponent,
  LoadingSpinnerComponent,
  GenericFilterComponent,
  CookieBannerComponent,
  FindPersonComponent,
  SearchJudicialsComponent,
  FindLocationComponent,
  FindTaskNameComponent,
  SearchLocationComponent,
  FindServiceComponent,
  SearchServiceComponent,
  FindWorkTypeComponent,
  SearchWorkTypeComponent,
  SearchVenueComponent,
  PaginationComponent,
  WriteAddressFieldComponent,
  WriteAddressInputsComponent
];

/**
 * Legacy component-list export for CommonLib compatibility. Use ExuiCommonLibModule or leaf modules for app setup;
 * do not redeclare classes already owned by those modules. This list is not the complete module surface.
 */
export const GOV_UI_COMPONENTS: (
  typeof HmctsIdentityBarComponent
  | typeof HmctsPaginationComponent
  | typeof HmctsSubNavigationComponent
  | typeof HmctsPrimaryNavigationComponent
  | typeof HmctsErrorSummaryComponent
  | typeof HmctsMainWrapperComponent
  | typeof HmctsBannerComponent
  | typeof GovukTableComponent
  | typeof GovUkCheckboxComponent
  | typeof GovUkFormGroupWrapperComponent
  | typeof GovUkLabelComponent
  | typeof GovUkErrorMessageComponent
  | typeof GovUkCheckboxesComponent
  | typeof GovUkRadioComponent
  | typeof GovUkRadiosComponent
  | typeof RemoveHostDirective
)[] = [
  HmctsIdentityBarComponent,
  HmctsPaginationComponent,
  HmctsSubNavigationComponent,
  HmctsPrimaryNavigationComponent,
  HmctsErrorSummaryComponent,
  HmctsMainWrapperComponent,
  HmctsBannerComponent,
  GovukTableComponent,
  GovUkInputComponent,
  GovUkCheckboxComponent,
  GovUkFormGroupWrapperComponent,
  GovUkLabelComponent,
  GovUkErrorMessageComponent,
  GovUkFieldsetComponent,
  GovUkDateComponent,
  GovUkCheckboxesComponent,
  GovUkRadioComponent,
  GovUkRadiosComponent,
  GovUkSelectComponent,
  GovUkTextareaComponent,
  GovUkFileUploadComponent,
  RemoveHostDirective
];

const COMMONLIB_MODULES = [
  AccessibilityModule,
  CheckboxListModule,
  ContactDetailsModule,
  CookieBannerModule,
  DueDateModule,
  PageWrapperModule,
  FeatureToggleModule,
  LetModule,
  SessionDialogModule,
  UserListModule,
  UserDetailsModule,
  InvitationModule,
  ShareCaseModule,
  SelectedCaseModule,
  TabsModule,
  CapitalizeModule,
  ServiceMessagesModule,
  LoadingSpinnerModule,
  GenericFilterModule,
  FindPersonModule,
  SearchJudicialsModule,
  FindLocationModule,
  FindTaskNameModule,
  SearchLocationModule,
  FindServiceModule,
  SearchServiceModule,
  FindWorkTypeModule,
  SearchWorkTypeModule,
  SearchVenueModule,
  PaginationModule,
  WriteAddressModule,
  GovInputModule,
  GovCheckboxModule,
  FormGroupModule,
  GovCheckboxesModule,
  GovDateModule,
  GovFileUploadModule,
  FormLabelModule,
  GovRadioModule,
  GovRadiosModule,
  GovSelectModule,
  GovukTableModule,
  GovTextareaModule,
  BannerModule,
  HmctsErrorSummaryModule,
  HmctsIdentityBarModule,
  HmctsMainWrapperModule,
  HmctsPaginationModule,
  HmctsPrimaryNavigationModule,
  HmctsSubNavigationModule,
  SafeHtmlModule,
  TermsConfirmationModule,
  TermsDisplayModule
];

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule.forChild([]),
    MatAutocompleteModule,
    MatTabsModule,
    MatInputModule,
    NgxPaginationModule,
    RpxTranslationModule.forChild(),
    ...COMMONLIB_MODULES
  ],
  providers: [{ provide: windowToken, useFactory: windowProvider }],
  exports: [...COMMONLIB_MODULES, PaginatePipe]
})
export class ExuiCommonLibModule {}
