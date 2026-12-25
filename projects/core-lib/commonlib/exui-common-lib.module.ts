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
import { AccessibilityModule } from '@hmcts/rpx-xui-core-lib/ui/accessibility';
import { CheckboxListModule } from '@hmcts/rpx-xui-core-lib/ui/checkbox-list';
import { ContactDetailsModule } from '@hmcts/rpx-xui-core-lib/ui/contact-details';
import { CookieBannerModule } from '@hmcts/rpx-xui-core-lib/ui/cookie-banner';
import { DueDateModule } from '@hmcts/rpx-xui-core-lib/ui/due-date';
import { PageWrapperModule } from '@hmcts/rpx-xui-core-lib/ui/page-wrapper';
import { FeatureToggleModule } from '@hmcts/rpx-xui-core-lib/ui/feature-toggle-directive';
import { LetModule } from '@hmcts/rpx-xui-core-lib/ui/let';
import { SessionDialogModule } from '@hmcts/rpx-xui-core-lib/ui/session-dialog';
import { UserListModule } from '@hmcts/rpx-xui-core-lib/ui/user-list';
import { UserDetailsModule } from '@hmcts/rpx-xui-core-lib/ui/user-details';
import { InvitationModule } from '@hmcts/rpx-xui-core-lib/ui/invitation';
import { ShareCaseModule } from '@hmcts/rpx-xui-core-lib/case/share-case';
import { SelectedCaseModule } from '@hmcts/rpx-xui-core-lib/case/selected-case';
import { TabsModule } from '@hmcts/rpx-xui-core-lib/ui/tabs';
import { CapitalizeModule } from '@hmcts/rpx-xui-core-lib/ui/capitalize';
import { ServiceMessagesModule } from '@hmcts/rpx-xui-core-lib/ui/service-messages';
import { LoadingSpinnerModule } from '@hmcts/rpx-xui-core-lib/ui/loading-spinner';
import { GenericFilterModule } from '@hmcts/rpx-xui-core-lib/ui/generic-filter';
import { FindPersonModule } from '@hmcts/rpx-xui-core-lib/ui/find-person';
import { SearchJudicialsModule } from '@hmcts/rpx-xui-core-lib/ui/search-judicials';
import { FindLocationModule } from '@hmcts/rpx-xui-core-lib/ui/find-location';
import { FindTaskNameModule } from '@hmcts/rpx-xui-core-lib/ui/find-task-name';
import { SearchLocationModule } from '@hmcts/rpx-xui-core-lib/ui/search-location';
import { FindServiceModule } from '@hmcts/rpx-xui-core-lib/ui/find-service';
import { SearchServiceModule } from '@hmcts/rpx-xui-core-lib/ui/search-service';
import { FindWorkTypeModule } from '@hmcts/rpx-xui-core-lib/ui/find-work-type';
import { SearchWorkTypeModule } from '@hmcts/rpx-xui-core-lib/ui/search-work-type';
import { SearchVenueModule } from '@hmcts/rpx-xui-core-lib/ui/search-venue';
import { PaginationModule } from '@hmcts/rpx-xui-core-lib/ui/pagination';
import { WriteAddressModule } from '@hmcts/rpx-xui-core-lib/ui/address';
import { GovInputModule } from '@hmcts/rpx-xui-core-lib/ui/gov-input';
import { GovCheckboxModule } from '@hmcts/rpx-xui-core-lib/ui/gov-checkbox';
import { FormGroupModule } from '@hmcts/rpx-xui-core-lib/ui/form-group';
import { GovCheckboxesModule } from '@hmcts/rpx-xui-core-lib/ui/gov-checkboxes';
import { GovDateModule } from '@hmcts/rpx-xui-core-lib/ui/gov-date';
import { GovFileUploadModule } from '@hmcts/rpx-xui-core-lib/ui/gov-file-upload';
import { FormLabelModule } from '@hmcts/rpx-xui-core-lib/ui/form-label';
import { GovRadioModule } from '@hmcts/rpx-xui-core-lib/ui/gov-radio';
import { GovRadiosModule } from '@hmcts/rpx-xui-core-lib/ui/gov-radios';
import { GovSelectModule } from '@hmcts/rpx-xui-core-lib/ui/gov-select';
import { GovukTableModule } from '@hmcts/rpx-xui-core-lib/ui/gov-uk-table';
import { GovTextareaModule } from '@hmcts/rpx-xui-core-lib/ui/gov-textarea';
import { BannerModule } from '@hmcts/rpx-xui-core-lib/ui/banner';
import { HmctsErrorSummaryModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-error-summary';
import { HmctsIdentityBarModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-identity-bar';
import { HmctsMainWrapperModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-main-wrapper';
import { HmctsPaginationModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-pagination';
import { HmctsPrimaryNavigationModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-primary-navigation';
import { HmctsSubNavigationModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-sub-navigation';
import { SafeHtmlModule } from '@hmcts/rpx-xui-core-lib/ui/safe-html';
import { TermsConfirmationModule } from '@hmcts/rpx-xui-core-lib/terms/confirmation';
import { TermsDisplayModule } from '@hmcts/rpx-xui-core-lib/terms/display';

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
