// Inventory: @hmcts/ccd-case-ui-toolkit 7.4.28 and source 64356ad3baa57f6dbb5b40bd946eda80317e2f8a (513 public names).
import type { Observable, Subscribable } from 'rxjs';
import type { Store } from '@ngrx/store';
import { PersonRole as FindPersonRole } from '@hmcts/rpx-xui-core-lib/ui/find-person';
import type { FilterFieldConfig } from '@hmcts/rpx-xui-core-lib/ui/search-location';
const compatiblePersonRoleDomains: FilterFieldConfig['domain'][] = [
  FindPersonRole.JUDICIAL, FindPersonRole.LEGAL_OPERATIONS, FindPersonRole.ADMIN, FindPersonRole.CTSC,
  FindPersonRole.ENFORCEMENT, FindPersonRole.ALL
];
void compatiblePersonRoleDomains;
import { CurrentUserService } from '@hmcts/rpx-xui-core-lib/case/current-user';
import type { UserDetails } from '@hmcts/rpx-xui-core-lib/case/current-user';
import { RoleCategory as CurrentUserRoleCategoryValue } from '@hmcts/rpx-xui-core-lib/case/current-user';
import type { RoleCategory as CurrentUserRoleCategoryType } from '@hmcts/rpx-xui-core-lib/case/current-user';
import { AMRoleSuffix, RoleCategory as NotifierRoleCategory, RoleKeyword } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { AMRoleSuffix as EditorRoleSuffix, RoleCategory as EditorRoleCategory, RoleKeyword as EditorRoleKeyword } from '@hmcts/rpx-xui-core-lib/case/editor-source';
const toolkitRoleApiTypeContracts: readonly [CurrentUserRoleCategoryType, CurrentUserRoleCategoryType] = [
  NotifierRoleCategory.ENFORCEMENT, EditorRoleCategory.JUDICIAL
];
const toolkitRoleApiValues = [CurrentUserRoleCategoryValue, AMRoleSuffix, RoleKeyword, EditorRoleSuffix, EditorRoleKeyword] as const;
void toolkitRoleApiTypeContracts;
void toolkitRoleApiValues;
import type { UserAccessType } from '@hmcts/rpx-xui-core-lib/case/models';
import type { UserAccessType as SharingUserAccessType } from '@hmcts/rpx-xui-core-lib/case/sharing';
import { WorkbasketFiltersComponent as WorkbasketFilterController } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { WorkbasketFiltersV22Component, WorkbasketFiltersV22Module } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters-v22';
import type { WorkbasketApplyEvent } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters-v22';
const v22WorkbasketEvent: WorkbasketApplyEvent = {
  selected: { caseState: [{ id: 'Open', name: 'Open' }, { id: 'Closed', name: 'Closed' }] },
  queryParams: { 'case-state': 'Open,Closed' }
};
const v22WorkbasketPublicTypes = [WorkbasketFiltersV22Component, WorkbasketFiltersV22Module] as const;
void v22WorkbasketEvent;
void v22WorkbasketPublicTypes;
// Published Toolkit production contracts use their canonical Core entry owners.
import { BrowserService } from '@hmcts/rpx-xui-core-lib/browser/user-agent';
import { Activity, ActivityBannerComponent, ActivityComponent, ActivityIconComponent, ActivityInfo, ActivityModule, ActivityPollingService, ActivityService, DisplayMode } from '@hmcts/rpx-xui-core-lib/case/activity';
import { CreateCaseFiltersComponent, CreateCaseFiltersModule, CreateCaseFiltersSelection } from '@hmcts/rpx-xui-core-lib/case/create-case-filters';
import { DefinitionsModule, DefinitionsService } from '@hmcts/rpx-xui-core-lib/case/definitions';
import { AlertComponent, AlertIconClassPipe, AlertMessageType, AlertModule } from '@hmcts/rpx-xui-core-lib/case/editor-alert';
import { BodyComponent } from '@hmcts/rpx-xui-core-lib/case/editor-body';
import { DateInputComponent } from '@hmcts/rpx-xui-core-lib/case/editor-date';
import { FooterComponent } from '@hmcts/rpx-xui-core-lib/case/editor-footer';
import { HeaderBarComponent, HeadersModule, NavigationComponent, NavigationItemComponent, PhaseComponent } from '@hmcts/rpx-xui-core-lib/case/editor-header';
import { NotificationBannerComponent, NotificationBannerHeaderClass, NotificationBannerType } from '@hmcts/rpx-xui-core-lib/case/editor-notification-banner';
import type { NotificationBannerConfig } from '@hmcts/rpx-xui-core-lib/case/editor-notification-banner';
import { AbstractFieldWriteComponent, AbstractFieldWriteJourneyComponent, AbstractJourneyComponent, AddCommentsComponent, AddCommentsErrorMessage, AddCommentsStep, AddressModel, AddressOption, AddressesService, Banner, BannersService, BeforeYouStartComponent, COMPONENT_PORTAL_INJECTION_TOKEN, CallbackErrorsComponent, CallbackErrorsContext, CaseBasicAccessViewComponent, CaseChallengedAccessRequestComponent, CaseChallengedAccessSuccessComponent, CaseCreateComponent, CaseEditComponent, CaseEditConfirmComponent, CaseEditDataModule, CaseEditDataService, CaseEditFormComponent, CaseEditPageComponent, CaseEditSubmitComponent, CaseEditWizardGuard, CaseEditorModule, CaseEventCompletionComponent, CaseEventCompletionTaskCancelledComponent, CaseEventCompletionTaskReassignedComponent, CaseEventTriggerComponent, CaseFieldService, CaseFlagFormFields, CaseFlagRefdataService, CaseFlagWizardStepTitle, CaseFullAccessViewComponent, CaseHeaderComponent, CaseHeaderModule, CaseListFiltersComponent, CaseListFiltersModule, CasePrinterComponent, CaseProgressComponent, CaseResolver, CaseSpecificAccessRequestComponent, CaseSpecificAccessSuccessComponent, CaseTimelineComponent, CaseTimelineDisplayMode, CaseTimelineModule, CaseViewComponent, CaseViewerComponent, CaseViewerModule, CcdCYAPageLabelFilterPipe, CcdCaseTitlePipe, CcdPageFieldsPipe, CcdTabFieldsPipe, CheckYourAnswersComponent, CloseQueryComponent, ConditionalShowFormDirective, ConditionalShowModule, ConditionalShowRegistrarService, ConfirmFlagStatusComponent, ConfirmStatusErrorMessage, ConfirmStatusStep, Confirmation, ConvertHrefToRouterService, DatetimePickerComponent, DeleteOrCancelDialogComponent, DialogsModule, DocumentDialogComponent, DocumentUrlPipe, DraftService, EnumDisplayDescriptionPipe, ErrorMessageComponent, EventCompletionReturnStates, EventCompletionStateMachineService, EventCompletionStates, EventMessageModule, EventStartComponent, EventStartModule, EventStartStateMachineService, EventStatusService, EventTriggerResolver, EventTriggerService, FieldLabelPipe, FieldWriteComponent, FieldsFilterPipe, FieldsPurger, FirstErrorPipe, FocusElementDirective, FocusElementModule, FormErrorService, FormValidatorsService, GreyBarService, IsMandatoryPipe, IsReadOnlyAndNotCollectionPipe, IsReadOnlyPipe, JudicialworkerService, LabelSubstitutorModule, LanguageInterpreterDisplayPipe, LinkCasesComponent, LinkedCasesErrorMessages, LinkedCasesEventTriggers, LinkedCasesPages, LoadingSpinnerModule, MULTIPLE_TASKS_FOUND, ManageCaseFlagsComponent, ManageCaseFlagsLabelDisplayPipe, MarkdownComponentModule, MoneyGbpInputComponent, MultipageComponentStateService, MultipleTasksExistComponent, NoLinkedCasesComponent, NoTasksAvailableComponent, OrderSummary, PageValidationService, PaletteModule, PaletteService, PaletteUtilsModule, Patterns, PipesModule, PrintUrlPipe, Profile, ProfileNotifier, ProfileResolver, ProfileService, QueryCaseDetailsHeaderComponent, QueryCheckYourAnswersComponent, QueryConfirmationComponent, QueryEventCompletionComponent, QueryManagementService, QueryWriteAddDocumentsComponent, QueryWriteDateInputComponent, QueryWriteRaiseQueryComponent, QueryWriteRespondToQueryComponent, RaiseQueryErrorMessage, ReadCookieService, RefdataCaseFlagType, RemoveDialogComponent, RespondToQueryErrorMessages, RouterHelperService, RouterLinkComponent, SaveOrDiscardDialogComponent, SearchFiltersComponent, SearchFiltersModule, SearchFiltersWrapperComponent, SearchLanguageInterpreterComponent, SearchLanguageInterpreterErrorMessage, SearchLanguageInterpreterStep, SelectFlagErrorMessage, SelectFlagLocationComponent, SelectFlagLocationErrorMessage, SelectFlagTypeComponent, SelectFlagTypeErrorMessage, TaskAssignedComponent, TaskCancelledComponent, TaskConflictComponent, TaskUnassignedComponent, UnLinkCasesComponent, UpdateFlagAddTranslationErrorMessage, UpdateFlagAddTranslationFormComponent, UpdateFlagAddTranslationStep, UpdateFlagComponent, UpdateFlagErrorMessage, UpdateFlagTitleDisplayPipe, Wizard, WizardFactoryService, WorkAllocationService, WorkbasketFiltersComponent, WorkbasketFiltersModule, WorkbasketInput, WorkbasketInputFilterService, WorkbasketInputModel, WriteAddressFieldComponent, WriteCaseFlagFieldComponent, WriteCaseLinkFieldComponent, WriteCollectionFieldComponent, WriteComplexFieldComponent, WriteDateContainerFieldComponent, WriteDateFieldComponent, WriteDocumentFieldComponent, WriteDynamicListFieldComponent, WriteDynamicMultiSelectListFieldComponent, WriteDynamicRadioListFieldComponent, WriteEmailFieldComponent, WriteFixedListFieldComponent, WriteFixedRadioListFieldComponent, WriteJudicialUserFieldComponent, WriteLinkedCasesFieldComponent, WriteMoneyGbpFieldComponent, WriteMultiSelectListFieldComponent, WriteNumberFieldComponent, WriteOrderSummaryFieldComponent, WriteOrganisationComplexFieldComponent, WriteOrganisationFieldComponent, WritePhoneUKFieldComponent, WriteRichTextAreaFieldComponent, WriteStaffUserFieldComponent, WriteTextAreaFieldComponent, WriteTextFieldComponent, WriteYesNoFieldComponent, editorRouting, initDialog, parseStaffUserSearchConfiguration, viewerRouting } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import type { CaseEditCaseSubmit, CaseEditGenerateCaseEventData, CaseEditGetNextPage, CaseEditSubmitForm, CaseEditValidationError, CaseEditonEventCanBeCompleted, CaseFlagState, DisplayedAccessReason, EventCompletionComponentEmitter, EventCompletionStateMachineContext, Journey, JourneyInstigator, Language, LinkedCasesState, ServiceConfig, StaffUserSearchConfigurationResult, TaskSearchParameter, TaskSearchParameters, WAFeatureConfig } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { TabComponent, TabsComponent } from '@hmcts/rpx-xui-core-lib/case/editor-tabs';
import { Alert, AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import type { AlertLevel } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { ErrorNotifierService, FocusService, NavigationNotifierService, NavigationOrigin } from '@hmcts/rpx-xui-core-lib/case/feedback/state';
import { CaseFileViewFieldComponent, CaseFileViewFolderComponent, CaseFileViewFolderDocumentActionsComponent, CaseFileViewFolderSelectorComponent, CaseFileViewFolderSortComponent, CaseFileViewFolderToggleComponent, CaseFileViewOverlayMenuComponent } from '@hmcts/rpx-xui-core-lib/case/file-view-read';
import { CaseFlagCheckYourAnswersPageStep, CaseFlagErrorMessage, CaseFlagFieldState, CaseFlagSummaryListComponent, CaseFlagSummaryListDisplayMode, CaseFlagTableComponent, FlagFieldDisplayPipe, ReadCaseFlagFieldComponent, UpdateFlagStep } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import { CaseHistoryViewerFieldComponent, EventLogComponent, EventLogDetailsComponent, EventLogTableComponent } from '@hmcts/rpx-xui-core-lib/case/history-read';
import { LinkCasesFromReasonValuePipe, LinkCasesReasonValuePipe, LinkedCasesFromTableComponent, LinkedCasesToTableComponent, ReadLinkedCasesFieldComponent } from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';
import type { StructuredLogEntry, StructuredLogLevel } from '@hmcts/rpx-xui-core-lib/case/logging';
import { CaseDetails, DRAFT_PREFIX, DRAFT_QUERY_PARAM, Draft, SortOrder } from '@hmcts/rpx-xui-core-lib/case/models';
import { AbstractAppConfig, AuthService, CCDCaseLinkType, CaseAccessUtils, CaseEditorConfig, CaseEventData, CaseEventTrigger, CaseField, CaseFlagDisplayContextParameter, CaseFlagStatus, CaseLink, CaseLinkResponse, CaseNotifier, CasePrintDocument, CaseTab, CaseView, CaseViewEvent, CaseViewTrigger, CasesService, ESQueryType, FieldType, FieldsUtils, FixedListItem, FormatTranslatorService, HttpError, HttpErrorService, HttpService, LinkCaseReason, LinkDetails, LinkFromReason, LinkReason, LinkedCasesResponse, LoadingModule, LoadingService, OrderService, RetryUtil, SessionStorageService, ShowCondition, Terms, WizardPage, WizardPageField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { AccessManagementBasicViewMockModel, AccessManagementRequestReviewMockModel, ChallengedAccessRequest, FieldTypeEnum, FlagDetail, FlagDetailDisplay, FlagDetailDisplayWithFormGroupPath, FlagPath, Flags, FlagsWithFormGroupPath, OptionsType, Orderable, Predicate, RequestedRole, RequestedRoleNote, ReviewSpecificAccessRequest, RoleAssignmentInfo, RoleAssignmentResponse, RoleCategory, RoleClassification, RoleGrantTypeCategory, RoleRequest, RoleRequestPayload, RoleType, SpecificAccessRequest } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CasePaymentHistoryViewerFieldComponent, PaymentField, WaysToPayFieldComponent } from '@hmcts/rpx-xui-core-lib/case/payment-read';
import { QualifyingQuestionDetailComponent, QualifyingQuestionOptionsComponent, QualifyingQuestionService, QualifyingQuestionsErrorMessage, TranslatedMarkdownDirective, TranslatedMarkdownModule } from '@hmcts/rpx-xui-core-lib/case/query-qualification';
import type { CaseTypeQualifyingQuestions, QualifyingQuestion } from '@hmcts/rpx-xui-core-lib/case/query-qualification';
import { QueryAttachmentsReadComponent, QueryCreateContext, QueryDetailsComponent, QueryItemResponseStatus, QueryListComponent, QueryListData, QueryListItem, ReadQueryManagementFieldComponent } from '@hmcts/rpx-xui-core-lib/case/query-read';
import type { CaseMessage, CaseQueriesCollection, QmCaseQueriesCollection, QueryListColumn, QueryMessage, QueryMessageDocument } from '@hmcts/rpx-xui-core-lib/case/query-read';
import { AbstractFieldReadComponent, CaseEvent, CaseFileViewService, CaseState, CaseType, CaseTypeLite, CaseworkerService, CcdCollectionTableCaseFieldsFilterPipe, DashPipe, DatePipe, Document, DocumentData, DocumentLinks, DocumentManagementService, DynamicListPipe, DynamicRadioListPipe, Embedded, EventCaseField, Fee, FeeValue, FieldReadComponent, FieldReadLabelComponent, FieldTypeSanitiser, FixedListPipe, FixedRadioListPipe, FormDocument, FormValueService, HRef, IsCompoundPipe, Jurisdiction, JurisdictionService, LabelFieldComponent, LabelSubstitutorDirective, LoadingSpinnerComponent, MarkdownComponent, OrganisationConverter, OrganisationService, PaletteContext, PlaceholderService, ReadCaseLinkFieldComponent, ReadCollectionFieldComponent, ReadComplexFieldCollectionTableComponent, ReadComplexFieldComponent, ReadComplexFieldRawComponent, ReadComplexFieldTableComponent, ReadDateFieldComponent, ReadDocumentFieldComponent, ReadDynamicListFieldComponent, ReadDynamicMultiSelectListFieldComponent, ReadDynamicRadioListFieldComponent, ReadEmailFieldComponent, ReadFieldsFilterPipe, ReadFixedListFieldComponent, ReadFixedRadioListFieldComponent, ReadJudicialUserFieldComponent, ReadMoneyGbpFieldComponent, ReadMultiSelectListFieldComponent, ReadNumberFieldComponent, ReadOrderSummaryFieldComponent, ReadOrderSummaryRowComponent, ReadOrganisationFieldComponent, ReadOrganisationFieldRawComponent, ReadOrganisationFieldTableComponent, ReadPhoneUKFieldComponent, ReadRichTextAreaFieldComponent, ReadStaffUserFieldComponent, ReadTextAreaFieldComponent, ReadTextFieldComponent, ReadYesNoFieldComponent, UnsupportedFieldComponent, WindowService, YesNoService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import type { ErrorMessage, Organisation, OrganisationAddress, OrganisationSuperUser, OrganisationVm, SimpleOrganisationModel, StaffCacheRoleCategory, StaffUser, StaffUserRoleCategory, StaffUserSearchConfiguration } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CaseReferencePipe } from '@hmcts/rpx-xui-core-lib/case/reference';
import { Field, PaginationMetadata, RequestOptionsBuilder, SearchInput, SearchResultView, SearchResultViewColumn, SearchResultViewItem, SearchResultViewItemComparatorFactory, SearchService, SortParameters, SortSearchResultPipe } from '@hmcts/rpx-xui-core-lib/case/search-data';
import type { SearchResultViewItemComparator, SearchView } from '@hmcts/rpx-xui-core-lib/case/search-data';
import { SearchResultComponent, SearchResultModule } from '@hmcts/rpx-xui-core-lib/case/search-results';
import { SessionErrorPageComponent } from '@hmcts/rpx-xui-core-lib/case/session-error';
import { SessionErrorRoute, SessionJsonErrorLogger, SessionStorageGuard } from '@hmcts/rpx-xui-core-lib/case/session-guard';
import { TestRouteSnapshotBuilder, aCaseField, caseMessagesMockData, createACL, createCaseEventTrigger, createCaseField, createComplexFieldOverride, createFieldType, createFixedListFieldType, createHiddenComplexFieldOverride, createMultiSelectListFieldType, createWizardPage, createWizardPageField, newCaseField, textFieldType } from '@hmcts/rpx-xui-core-lib/case/testing';
import { CaseListComponent, CaseListModule, DateTimeFormatUtils, TableColumnConfig, TableConfig } from '@hmcts/rpx-xui-core-lib/ui/case-list';
import { PaginationComponent } from '@hmcts/rpx-xui-core-lib/ui/ccd-pagination';
import { PaginationModule } from '@hmcts/rpx-xui-core-lib/ui/pagination';
import { TabsModule } from '@hmcts/rpx-xui-core-lib/ui/tabs';
import { safeJsonParse } from '@hmcts/rpx-xui-core-lib/util/json';

export const toolkitPublicValues = [
  AbstractAppConfig,
  AuthService,
  CCDCaseLinkType,
  CaseAccessUtils,
  CaseEditorConfig,
  CaseEventData,
  CaseEventTrigger,
  CaseField,
  CaseFlagDisplayContextParameter,
  CaseFlagStatus,
  CaseLink,
  CaseLinkResponse,
  CaseNotifier,
  CasePrintDocument,
  CaseTab,
  CaseView,
  CaseViewEvent,
  CaseViewTrigger,
  CasesService,
  ESQueryType,
  FieldType,
  FieldsUtils,
  FixedListItem,
  FormatTranslatorService,
  HttpError,
  HttpErrorService,
  HttpService,
  LinkCaseReason,
  LinkDetails,
  LinkFromReason,
  LinkReason,
  LinkedCasesResponse,
  LoadingModule,
  LoadingService,
  OrderService,
  RetryUtil,
  SessionStorageService,
  ShowCondition,
  Terms,
  WizardPage,
  WizardPageField,
  AbstractFieldReadComponent,
  CaseEvent,
  CaseFileViewService,
  CaseState,
  CaseType,
  CaseTypeLite,
  CaseworkerService,
  CcdCollectionTableCaseFieldsFilterPipe,
  DashPipe,
  DatePipe,
  Document,
  DocumentData,
  DocumentLinks,
  DocumentManagementService,
  DynamicListPipe,
  DynamicRadioListPipe,
  Embedded,
  EventCaseField,
  Fee,
  FeeValue,
  FieldReadComponent,
  FieldReadLabelComponent,
  FieldTypeSanitiser,
  FixedListPipe,
  FixedRadioListPipe,
  FormDocument,
  FormValueService,
  HRef,
  IsCompoundPipe,
  Jurisdiction,
  JurisdictionService,
  LabelFieldComponent,
  LabelSubstitutorDirective,
  LoadingSpinnerComponent,
  MarkdownComponent,
  OrganisationConverter,
  OrganisationService,
  PaletteContext,
  PlaceholderService,
  ReadCaseLinkFieldComponent,
  ReadCollectionFieldComponent,
  ReadComplexFieldCollectionTableComponent,
  ReadComplexFieldComponent,
  ReadComplexFieldRawComponent,
  ReadComplexFieldTableComponent,
  ReadDateFieldComponent,
  ReadDocumentFieldComponent,
  ReadDynamicListFieldComponent,
  ReadDynamicMultiSelectListFieldComponent,
  ReadDynamicRadioListFieldComponent,
  ReadEmailFieldComponent,
  ReadFieldsFilterPipe,
  ReadFixedListFieldComponent,
  ReadFixedRadioListFieldComponent,
  ReadJudicialUserFieldComponent,
  ReadMoneyGbpFieldComponent,
  ReadMultiSelectListFieldComponent,
  ReadNumberFieldComponent,
  ReadOrderSummaryFieldComponent,
  ReadOrderSummaryRowComponent,
  ReadOrganisationFieldComponent,
  ReadOrganisationFieldRawComponent,
  ReadOrganisationFieldTableComponent,
  ReadPhoneUKFieldComponent,
  ReadRichTextAreaFieldComponent,
  ReadStaffUserFieldComponent,
  ReadTextAreaFieldComponent,
  ReadTextFieldComponent,
  ReadYesNoFieldComponent,
  UnsupportedFieldComponent,
  WindowService,
  YesNoService,
  AbstractFieldWriteComponent,
  AbstractFieldWriteJourneyComponent,
  AbstractJourneyComponent,
  AddCommentsComponent,
  AddCommentsErrorMessage,
  AddCommentsStep,
  AddressModel,
  AddressOption,
  AddressesService,
  Banner,
  BannersService,
  BeforeYouStartComponent,
  COMPONENT_PORTAL_INJECTION_TOKEN,
  CallbackErrorsComponent,
  CallbackErrorsContext,
  CaseBasicAccessViewComponent,
  CaseChallengedAccessRequestComponent,
  CaseChallengedAccessSuccessComponent,
  CaseCreateComponent,
  CaseEditComponent,
  CaseEditConfirmComponent,
  CaseEditDataModule,
  CaseEditDataService,
  CaseEditFormComponent,
  CaseEditPageComponent,
  CaseEditSubmitComponent,
  CaseEditWizardGuard,
  CaseEditorModule,
  CaseEventCompletionComponent,
  CaseEventCompletionTaskCancelledComponent,
  CaseEventCompletionTaskReassignedComponent,
  CaseEventTriggerComponent,
  CaseFieldService,
  CaseFlagFormFields,
  CaseFlagRefdataService,
  CaseFlagWizardStepTitle,
  CaseFullAccessViewComponent,
  CaseHeaderComponent,
  CaseHeaderModule,
  CaseListFiltersComponent,
  CaseListFiltersModule,
  CasePrinterComponent,
  CaseProgressComponent,
  CaseResolver,
  CaseSpecificAccessRequestComponent,
  CaseSpecificAccessSuccessComponent,
  CaseTimelineComponent,
  CaseTimelineDisplayMode,
  CaseTimelineModule,
  CaseViewComponent,
  CaseViewerComponent,
  CaseViewerModule,
  CcdCYAPageLabelFilterPipe,
  CcdCaseTitlePipe,
  CcdPageFieldsPipe,
  CcdTabFieldsPipe,
  CheckYourAnswersComponent,
  CloseQueryComponent,
  ConditionalShowFormDirective,
  ConditionalShowModule,
  ConditionalShowRegistrarService,
  ConfirmFlagStatusComponent,
  ConfirmStatusErrorMessage,
  ConfirmStatusStep,
  Confirmation,
  ConvertHrefToRouterService,
  DatetimePickerComponent,
  DeleteOrCancelDialogComponent,
  DialogsModule,
  DocumentDialogComponent,
  DocumentUrlPipe,
  DraftService,
  EnumDisplayDescriptionPipe,
  ErrorMessageComponent,
  EventCompletionReturnStates,
  EventCompletionStateMachineService,
  EventCompletionStates,
  EventMessageModule,
  EventStartComponent,
  EventStartModule,
  EventStartStateMachineService,
  EventStatusService,
  EventTriggerResolver,
  EventTriggerService,
  FieldLabelPipe,
  FieldWriteComponent,
  FieldsFilterPipe,
  FieldsPurger,
  FirstErrorPipe,
  FocusElementDirective,
  FocusElementModule,
  FormErrorService,
  FormValidatorsService,
  GreyBarService,
  IsMandatoryPipe,
  IsReadOnlyAndNotCollectionPipe,
  IsReadOnlyPipe,
  JudicialworkerService,
  LabelSubstitutorModule,
  LanguageInterpreterDisplayPipe,
  LinkCasesComponent,
  LinkedCasesErrorMessages,
  LinkedCasesEventTriggers,
  LinkedCasesPages,
  LoadingSpinnerModule,
  MULTIPLE_TASKS_FOUND,
  ManageCaseFlagsComponent,
  ManageCaseFlagsLabelDisplayPipe,
  MarkdownComponentModule,
  MoneyGbpInputComponent,
  MultipageComponentStateService,
  MultipleTasksExistComponent,
  NoLinkedCasesComponent,
  NoTasksAvailableComponent,
  OrderSummary,
  PageValidationService,
  PaletteModule,
  PaletteService,
  PaletteUtilsModule,
  Patterns,
  PipesModule,
  PrintUrlPipe,
  Profile,
  ProfileNotifier,
  ProfileResolver,
  ProfileService,
  QueryCaseDetailsHeaderComponent,
  QueryCheckYourAnswersComponent,
  QueryConfirmationComponent,
  QueryEventCompletionComponent,
  QueryManagementService,
  QueryWriteAddDocumentsComponent,
  QueryWriteDateInputComponent,
  QueryWriteRaiseQueryComponent,
  QueryWriteRespondToQueryComponent,
  RaiseQueryErrorMessage,
  ReadCookieService,
  RefdataCaseFlagType,
  RemoveDialogComponent,
  RespondToQueryErrorMessages,
  RouterHelperService,
  RouterLinkComponent,
  SaveOrDiscardDialogComponent,
  SearchFiltersComponent,
  SearchFiltersModule,
  SearchFiltersWrapperComponent,
  SearchLanguageInterpreterComponent,
  SearchLanguageInterpreterErrorMessage,
  SearchLanguageInterpreterStep,
  SelectFlagErrorMessage,
  SelectFlagLocationComponent,
  SelectFlagLocationErrorMessage,
  SelectFlagTypeComponent,
  SelectFlagTypeErrorMessage,
  TaskAssignedComponent,
  TaskCancelledComponent,
  TaskConflictComponent,
  TaskUnassignedComponent,
  UnLinkCasesComponent,
  UpdateFlagAddTranslationErrorMessage,
  UpdateFlagAddTranslationFormComponent,
  UpdateFlagAddTranslationStep,
  UpdateFlagComponent,
  UpdateFlagErrorMessage,
  UpdateFlagTitleDisplayPipe,
  Wizard,
  WizardFactoryService,
  WorkAllocationService,
  WorkbasketFiltersComponent,
  WorkbasketFiltersModule,
  WorkbasketInput,
  WorkbasketInputFilterService,
  WorkbasketInputModel,
  WriteAddressFieldComponent,
  WriteCaseFlagFieldComponent,
  WriteCaseLinkFieldComponent,
  WriteCollectionFieldComponent,
  WriteComplexFieldComponent,
  WriteDateContainerFieldComponent,
  WriteDateFieldComponent,
  WriteDocumentFieldComponent,
  WriteDynamicListFieldComponent,
  WriteDynamicMultiSelectListFieldComponent,
  WriteDynamicRadioListFieldComponent,
  WriteEmailFieldComponent,
  WriteFixedListFieldComponent,
  WriteFixedRadioListFieldComponent,
  WriteJudicialUserFieldComponent,
  WriteLinkedCasesFieldComponent,
  WriteMoneyGbpFieldComponent,
  WriteMultiSelectListFieldComponent,
  WriteNumberFieldComponent,
  WriteOrderSummaryFieldComponent,
  WriteOrganisationComplexFieldComponent,
  WriteOrganisationFieldComponent,
  WritePhoneUKFieldComponent,
  WriteRichTextAreaFieldComponent,
  WriteStaffUserFieldComponent,
  WriteTextAreaFieldComponent,
  WriteTextFieldComponent,
  WriteYesNoFieldComponent,
  editorRouting,
  initDialog,
  parseStaffUserSearchConfiguration,
  viewerRouting,
  Activity,
  ActivityBannerComponent,
  ActivityComponent,
  ActivityIconComponent,
  ActivityInfo,
  ActivityModule,
  ActivityPollingService,
  ActivityService,
  DisplayMode,
  Alert,
  AlertService,
  AlertComponent,
  AlertIconClassPipe,
  AlertMessageType,
  AlertModule,
  BodyComponent,
  BrowserService,
  CaseDetails,
  DRAFT_PREFIX,
  DRAFT_QUERY_PARAM,
  Draft,
  SortOrder,
  CaseFileViewFieldComponent,
  CaseFileViewFolderComponent,
  CaseFileViewFolderDocumentActionsComponent,
  CaseFileViewFolderSelectorComponent,
  CaseFileViewFolderSortComponent,
  CaseFileViewFolderToggleComponent,
  CaseFileViewOverlayMenuComponent,
  CaseFlagCheckYourAnswersPageStep,
  CaseFlagErrorMessage,
  CaseFlagFieldState,
  CaseFlagSummaryListComponent,
  CaseFlagSummaryListDisplayMode,
  CaseFlagTableComponent,
  FlagFieldDisplayPipe,
  ReadCaseFlagFieldComponent,
  UpdateFlagStep,
  CaseHistoryViewerFieldComponent,
  EventLogComponent,
  EventLogDetailsComponent,
  EventLogTableComponent,
  CaseListComponent,
  CaseListModule,
  DateTimeFormatUtils,
  TableColumnConfig,
  TableConfig,
  QueryAttachmentsReadComponent,
  QueryCreateContext,
  QueryDetailsComponent,
  QueryItemResponseStatus,
  QueryListComponent,
  QueryListData,
  QueryListItem,
  ReadQueryManagementFieldComponent,
  CasePaymentHistoryViewerFieldComponent,
  PaymentField,
  WaysToPayFieldComponent,
  CaseReferencePipe,
  QualifyingQuestionDetailComponent,
  QualifyingQuestionOptionsComponent,
  QualifyingQuestionService,
  QualifyingQuestionsErrorMessage,
  TranslatedMarkdownDirective,
  TranslatedMarkdownModule,
  CreateCaseFiltersComponent,
  CreateCaseFiltersModule,
  CreateCaseFiltersSelection,
  DateInputComponent,
  DefinitionsModule,
  DefinitionsService,
  ErrorNotifierService,
  FocusService,
  NavigationNotifierService,
  NavigationOrigin,
  Field,
  PaginationMetadata,
  RequestOptionsBuilder,
  SearchInput,
  SearchResultView,
  SearchResultViewColumn,
  SearchResultViewItem,
  SearchResultViewItemComparatorFactory,
  SearchService,
  SortParameters,
  SortSearchResultPipe,
  FooterComponent,
  HeaderBarComponent,
  HeadersModule,
  NavigationComponent,
  NavigationItemComponent,
  PhaseComponent,
  LinkCasesFromReasonValuePipe,
  LinkCasesReasonValuePipe,
  LinkedCasesFromTableComponent,
  LinkedCasesToTableComponent,
  ReadLinkedCasesFieldComponent,
  NotificationBannerComponent,
  NotificationBannerHeaderClass,
  NotificationBannerType,
  PaginationComponent,
  PaginationModule,
  SearchResultComponent,
  SearchResultModule,
  SessionErrorPageComponent,
  SessionErrorRoute,
  SessionJsonErrorLogger,
  SessionStorageGuard,
  StructuredLoggerService,
  TabComponent,
  TabsComponent,
  TabsModule,
  TestRouteSnapshotBuilder,
  aCaseField,
  caseMessagesMockData,
  createACL,
  createCaseEventTrigger,
  createCaseField,
  createComplexFieldOverride,
  createFieldType,
  createFixedListFieldType,
  createHiddenComplexFieldOverride,
  createMultiSelectListFieldType,
  createWizardPage,
  createWizardPageField,
  newCaseField,
  textFieldType,
  safeJsonParse,
];

export type ToolkitPublicTypes = {
  AccessManagementBasicViewMockModel: AccessManagementBasicViewMockModel;
  AccessManagementRequestReviewMockModel: AccessManagementRequestReviewMockModel;
  ChallengedAccessRequest: ChallengedAccessRequest;
  FieldTypeEnum: FieldTypeEnum;
  FlagDetail: FlagDetail;
  FlagDetailDisplay: FlagDetailDisplay;
  FlagDetailDisplayWithFormGroupPath: FlagDetailDisplayWithFormGroupPath;
  FlagPath: FlagPath;
  Flags: Flags;
  FlagsWithFormGroupPath: FlagsWithFormGroupPath;
  OptionsType: OptionsType;
  Orderable: Orderable;
  Predicate: Predicate<never>;
  RequestedRole: RequestedRole;
  RequestedRoleNote: RequestedRoleNote;
  ReviewSpecificAccessRequest: ReviewSpecificAccessRequest;
  RoleAssignmentInfo: RoleAssignmentInfo;
  RoleAssignmentResponse: RoleAssignmentResponse;
  RoleCategory: RoleCategory;
  RoleClassification: RoleClassification;
  RoleGrantTypeCategory: RoleGrantTypeCategory;
  RoleRequest: RoleRequest;
  RoleRequestPayload: RoleRequestPayload;
  RoleType: RoleType;
  SpecificAccessRequest: SpecificAccessRequest;
  ErrorMessage: ErrorMessage;
  Organisation: Organisation;
  OrganisationAddress: OrganisationAddress;
  OrganisationSuperUser: OrganisationSuperUser;
  OrganisationVm: OrganisationVm;
  SimpleOrganisationModel: SimpleOrganisationModel;
  StaffCacheRoleCategory: StaffCacheRoleCategory;
  StaffUser: StaffUser;
  StaffUserRoleCategory: StaffUserRoleCategory;
  StaffUserSearchConfiguration: StaffUserSearchConfiguration;
  CaseEditCaseSubmit: CaseEditCaseSubmit;
  CaseEditGenerateCaseEventData: CaseEditGenerateCaseEventData;
  CaseEditGetNextPage: CaseEditGetNextPage;
  CaseEditSubmitForm: CaseEditSubmitForm;
  CaseEditValidationError: CaseEditValidationError;
  CaseEditonEventCanBeCompleted: CaseEditonEventCanBeCompleted;
  CaseFlagState: CaseFlagState;
  DisplayedAccessReason: DisplayedAccessReason;
  EventCompletionComponentEmitter: EventCompletionComponentEmitter;
  EventCompletionStateMachineContext: EventCompletionStateMachineContext;
  Journey: Journey;
  JourneyInstigator: JourneyInstigator;
  Language: Language;
  LinkedCasesState: LinkedCasesState;
  ServiceConfig: ServiceConfig;
  StaffUserSearchConfigurationResult: StaffUserSearchConfigurationResult;
  TaskSearchParameter: TaskSearchParameter;
  TaskSearchParameters: TaskSearchParameters;
  WAFeatureConfig: WAFeatureConfig;
  AlertLevel: AlertLevel;
  CaseMessage: CaseMessage;
  CaseQueriesCollection: CaseQueriesCollection;
  QmCaseQueriesCollection: QmCaseQueriesCollection;
  QueryListColumn: QueryListColumn;
  QueryMessage: QueryMessage;
  QueryMessageDocument: QueryMessageDocument;
  CaseTypeQualifyingQuestions: CaseTypeQualifyingQuestions;
  QualifyingQuestion: QualifyingQuestion;
  SearchResultViewItemComparator: SearchResultViewItemComparator;
  SearchView: SearchView;
  NotificationBannerConfig: NotificationBannerConfig;
  StructuredLogEntry: StructuredLogEntry;
  StructuredLogLevel: StructuredLogLevel;
};

// Toolkit address/workbasket constructors and tab/pagination inputs differ from their CommonLib namesakes.
export const toolkitAddress = new AddressModel();
toolkitAddress.AddressLine1 = '1 Test Street';
export const toolkitWorkbasket = new WorkbasketInput();
toolkitWorkbasket.workbasketInputs = [];
export type ToolkitTabInputs = Pick<InstanceType<typeof TabComponent>, 'id' | 'title' | 'selected'>;
export type ToolkitPaginationInputs = Pick<InstanceType<typeof PaginationComponent>, 'autoHide' | 'maxSize' | 'previousLabel' | 'nextLabel'>;

// Programmatic workbasket state/operations use the selective controller; CCD templates use the compatibility adapter.
export type ToolkitWorkbasketController = Pick<InstanceType<typeof WorkbasketFilterController>,
  'apply' |
  'formGroup' |
  'getMetadataFields' |
  'initialised' |
  'isApplyButtonDisabled' |
  'isCaseStatesDropdownDisabled' |
  'isCaseTypesDropdownDisabled' |
  'isSearchableAndWorkbasketInputsReady' |
  'ngOnInit' |
  'onCaseTypeIdChange' |
  'onJurisdictionIdChange' |
  'reset' |
  'scrollToTop' |
  'selected' |
  'selectedCaseTypeStates' |
  'selectedJurisdictionCaseTypes' |
  'updateFormGroupFilters' |
  'workbasketDefaults' |
  'workbasketInputs' |
  'workbasketInputsReady'>;
export const toolkitWorkbasketParamNames = [
  WorkbasketFilterController.PARAM_CASE_STATE,
  WorkbasketFilterController.PARAM_CASE_TYPE,
  WorkbasketFilterController.PARAM_JURISDICTION,
];
export type ToolkitWorkbasketAdapterState = Pick<InstanceType<typeof WorkbasketFiltersComponent>, 'caseFields' | 'getCaseFields'>;

// Keep Toolkit PR #2360's async public signatures through the packed Core declarations.
type ToolkitContract<T extends true> = T;
type IsEqual<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type IsNotAny<T> = 0 extends (1 & T) ? false : true;
declare const flagFieldDisplay: FlagFieldDisplayPipe;
declare const promiseLikeValue: PromiseLike<string>;
declare const observableValue: Observable<string>;
declare const subscribableValue: Subscribable<string>;
const promiseLikeResult = flagFieldDisplay.transform(promiseLikeValue);
const observableResult = flagFieldDisplay.transform(observableValue);
const subscribableResult = flagFieldDisplay.transform(subscribableValue);
const nullResult = flagFieldDisplay.transform(null);
type PromiseLikeResultContract = ToolkitContract<IsEqual<typeof promiseLikeResult, string | null>>;
type ObservableResultContract = ToolkitContract<IsEqual<typeof observableResult, string | null>>;
type SubscribableResultContract = ToolkitContract<IsEqual<typeof subscribableResult, string | null>>;
type NullResultContract = ToolkitContract<IsEqual<typeof nullResult, null>>;
type PromiseLikeResultNotAny = ToolkitContract<IsNotAny<typeof promiseLikeResult>>;
type ObservableResultNotAny = ToolkitContract<IsNotAny<typeof observableResult>>;
type SubscribableResultNotAny = ToolkitContract<IsNotAny<typeof subscribableResult>>;
type CaseEditSubmitUsesRxjsObservable = ToolkitContract<IsEqual<
  ReturnType<CaseEditSubmitForm['submit']>, Observable<object>
>>;
export type ToolkitAsyncTypeContracts = [
  PromiseLikeResultContract,
  ObservableResultContract,
  SubscribableResultContract,
  NullResultContract,
  PromiseLikeResultNotAny,
  ObservableResultNotAny,
  SubscribableResultNotAny,
  CaseEditSubmitUsesRxjsObservable
];
void promiseLikeResult;
void observableResult;
void subscribableResult;
void nullResult;

// RoleAssignmentInfo snapshot from CCD Toolkit 1323f52f622aa8ca2f3af9adef120edf8124d089,
// shared/domain/user/user-details.model.ts:13–27. The packed fixture needs no legacy package.
interface LegacyToolkitRoleAssignmentInfo {
  primaryLocation?: string;
  baseLocation?: string;
  jurisdiction?: string;
  substantive?: string;
  isCaseAllocator: boolean;
  bookable?: boolean | string;
  region?: string;
  roleType?: string;
  roleName?: string;
  roleCategory?: string;
  beginTime?: string;
  endTime?: string;
  caseId?: string;
}

export type ToolkitRoleAssignmentInfoContracts = [
  ToolkitContract<RoleAssignmentInfo extends LegacyToolkitRoleAssignmentInfo ? true : false>,
  ToolkitContract<LegacyToolkitRoleAssignmentInfo extends RoleAssignmentInfo ? true : false>,
  ToolkitContract<IsEqual<RoleAssignmentInfo, LegacyToolkitRoleAssignmentInfo>>
];
interface ConsumerUserState {
  userDetails: UserDetails;
}

declare const appStore: Store<ConsumerUserState>;
const selectedUserDetails: Observable<UserDetails> = CurrentUserService.selectUserDetails(
  appStore,
  (state) => state.userDetails
);
void selectedUserDetails;

interface LegacyUserAccessType {
  jurisdictionId: string;
  organisationProfileId: string;
  accessTypeId: string;
  enabled: boolean;
}

type UserAccessTypeMatchesPinnedCommonLib = ToolkitContract<IsEqual<UserAccessType, LegacyUserAccessType>>;
type UserAccessTypeKeysAreExact = ToolkitContract<IsEqual<keyof UserAccessType, keyof LegacyUserAccessType>>;
type UserAccessTypePublicEntriesAgree = ToolkitContract<IsEqual<UserAccessType, SharingUserAccessType>>;
declare const userAccessType: UserAccessType;
const serializedUserAccessType: string = JSON.stringify(userAccessType);
const restoredUserAccessType: UserAccessType = JSON.parse(serializedUserAccessType);
void restoredUserAccessType;
export type UserAccessTypePublicContracts = [UserAccessTypeMatchesPinnedCommonLib, UserAccessTypeKeysAreExact,
  UserAccessTypePublicEntriesAgree];
