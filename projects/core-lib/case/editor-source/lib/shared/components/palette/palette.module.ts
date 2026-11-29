import { HistoryReadModule } from '@hmcts/rpx-xui-core-lib/case/history-read';
import { QueryReadModule } from '@hmcts/rpx-xui-core-lib/case/query-read';
import { LinkedCasesReadModule } from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';
import { FlagsReadModule } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import { FileViewReadModule } from '@hmcts/rpx-xui-core-lib/case/file-view-read';
import { PaymentReadModule } from '@hmcts/rpx-xui-core-lib/case/payment-read';
import { FieldReadModule, ReadFieldServicesModule } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import {
  NgxMatDatepickerActions,
  NgxMatDatepickerApply,
  NgxMatDatepickerInput,
  NgxMatDatepickerToggle,
  NgxMatDatetimepicker
} from '@ngxmc/datetime-picker';
import { OverlayModule } from '@angular/cdk/overlay';
import { CdkTreeModule } from '@angular/cdk/tree';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, NgModule, Provider, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterModule } from '@angular/router';
import { NgxEditorModule } from 'ngx-editor';
import { MarkdownModule } from 'ngx-markdown';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { HeadersModule } from '@hmcts/rpx-xui-core-lib/case/editor-header';
import { TabsModule } from '@hmcts/rpx-xui-core-lib/case/editor-tabs';
import { BannersModule } from '../../../components/banners/banners.module';
import { BodyModule } from '@hmcts/rpx-xui-core-lib/case/editor-body';
import { FootersModule } from '@hmcts/rpx-xui-core-lib/case/editor-footer';
import { FormModule } from '../../../components/form/form.module';
import { CaseEditDataModule } from '../../commons/case-edit-data';
import { LabelSubstitutorModule } from '../../directives/substitutor';
import { TranslatedMarkdownModule } from '../../directives/welsh-translated-markdown';
import { PipesModule } from '../../pipes/pipes.module';
import { CaseFlagRefdataService } from '../../services/case-flag/case-flag-refdata.service';
import { FormValidatorsService } from '../../services/form/form-validators.service';
import { LoadingModule } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CaseEventCompletionComponent,
  CaseEventCompletionTaskCancelledComponent,
  CaseEventCompletionTaskReassignedComponent
} from '../case-editor/case-event-completion';
import { WriteAddressFieldComponent } from './address/write-address-field.component';
import { FieldWriteComponent } from './base-field';
import {
  AddCommentsComponent,
  ConfirmFlagStatusComponent,
  LanguageInterpreterDisplayPipe,
  ManageCaseFlagsComponent,
  ManageCaseFlagsLabelDisplayPipe,
  SearchLanguageInterpreterComponent,
  SelectFlagLocationComponent,
  SelectFlagTypeComponent,
  UpdateFlagAddTranslationFormComponent,
  UpdateFlagComponent,
  UpdateFlagTitleDisplayPipe,
  WriteCaseFlagFieldComponent
} from './case-flag';
import { WriteCaseLinkFieldComponent } from './case-link/write-case-link-field.component';
import { WriteCollectionFieldComponent } from './collection';
import { CollectionCreateCheckerService } from './collection/collection-create-checker.service';
import { WriteComplexFieldComponent } from './complex';
import { WriteDateContainerFieldComponent, WriteDateFieldComponent } from './date';
import { DatetimePickerComponent } from './datetime-picker';
import { DocumentUrlPipe } from './document';
import { FileUploadProgressGuard } from './document/file-upload-progress.guard';
import { FileUploadStateService } from './document/file-upload-state.service';
import { WriteDocumentFieldComponent } from './document/write-document-field.component';
import { WriteDynamicListFieldComponent } from './dynamic-list/write-dynamic-list-field.component';
import { WriteDynamicMultiSelectListFieldComponent } from './dynamic-multi-select-list';
import { WriteDynamicRadioListFieldComponent } from './dynamic-radio-list/write-dynamic-radio-list-field.component';
import { WriteEmailFieldComponent } from './email';
import { WriteFixedListFieldComponent } from './fixed-list';
import { WriteFixedRadioListFieldComponent } from './fixed-radio-list';
import { WriteJudicialUserFieldComponent } from './judicial-user';
import { WriteStaffUserFieldComponent } from './staff-user';
import {
  BeforeYouStartComponent,
  CheckYourAnswersComponent,
  LinkCasesComponent,
  NoLinkedCasesComponent,
  UnLinkCasesComponent,
  WriteLinkedCasesFieldComponent
} from './linked-cases';
import { LinkedCasesService } from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';
import { MarkdownComponentModule } from './markdown';
import { MoneyGbpInputComponent, WriteMoneyGbpFieldComponent } from './money-gbp';
import { WriteMultiSelectListFieldComponent } from './multi-select-list';
import { WriteNumberFieldComponent } from './number';
import { WriteOrderSummaryFieldComponent } from './order-summary';
import { WriteOrganisationComplexFieldComponent, WriteOrganisationFieldComponent } from './organisation';
import { PaletteService } from './palette.service';
import { PALETTE_PROVIDER } from './palette-provider';
import { WritePhoneUKFieldComponent } from './phone-uk';
import {
  QualifyingQuestionDetailComponent,
  QualifyingQuestionOptionsComponent,
  QueryCaseDetailsHeaderComponent,
  QueryCheckYourAnswersComponent,
  QueryEventCompletionComponent,
  QueryWriteAddDocumentsComponent,
  QueryWriteDateInputComponent,
  QueryWriteRaiseQueryComponent,
  QueryWriteRespondToQueryComponent,
  CloseQueryComponent
} from './query-management';
import { QualifyingQuestionService, QueryManagementService } from './query-management/services';
import { WriteTextFieldComponent } from './text';
import { WriteTextAreaFieldComponent } from './text-area';
import { PaletteUtilsModule } from './utils';
import { WriteYesNoFieldComponent } from './yes-no';
import { QueryConfirmationComponent } from './query-management/components/query-confirmation/query-confirmation.component';
import { QueryManagementUtils } from '@hmcts/rpx-xui-core-lib/case/query-read';
import { ErrorsModule } from '../error/errors.module';
import { WriteRichTextAreaFieldComponent } from './rich-text-area';

const PALETTE_COMPONENTS = [
  DatetimePickerComponent,
  FieldWriteComponent,
  MoneyGbpInputComponent,

  // Write
  WriteJudicialUserFieldComponent,
  WriteStaffUserFieldComponent,
  WriteAddressFieldComponent,
  WriteComplexFieldComponent,
  WriteOrganisationComplexFieldComponent,
  WriteDocumentFieldComponent,
  WriteDynamicListFieldComponent,
  WriteDynamicRadioListFieldComponent,
  WriteTextFieldComponent,
  WriteTextAreaFieldComponent,
  WriteDateContainerFieldComponent,
  WriteRichTextAreaFieldComponent,
  WritePhoneUKFieldComponent,
  WriteNumberFieldComponent,
  WriteEmailFieldComponent,
  WriteDateFieldComponent,
  WriteCaseFlagFieldComponent,
  WriteLinkedCasesFieldComponent,

  // new
  WriteYesNoFieldComponent,
  WriteOrganisationFieldComponent,
  WriteOrganisationComplexFieldComponent,
  WriteOrderSummaryFieldComponent,
  WriteMoneyGbpFieldComponent,
  WriteDateContainerFieldComponent,
  WriteMultiSelectListFieldComponent,
  WriteFixedListFieldComponent,
  WriteFixedRadioListFieldComponent,
  WriteCaseLinkFieldComponent,
  WriteCollectionFieldComponent,

  // ComponentLauncher web components

  // component for dynamic list
  WriteDynamicMultiSelectListFieldComponent,
  WriteDynamicRadioListFieldComponent,
  WriteDynamicListFieldComponent,
  // Components for case flags
  SelectFlagTypeComponent,
  SearchLanguageInterpreterComponent,
  SelectFlagLocationComponent,
  ManageCaseFlagsComponent,
  AddCommentsComponent,
  UpdateFlagComponent,
  ConfirmFlagStatusComponent,
  UpdateFlagAddTranslationFormComponent,
  // Components for linked cases

  BeforeYouStartComponent,
  LinkCasesComponent,
  CheckYourAnswersComponent,
  UnLinkCasesComponent,
  NoLinkedCasesComponent,

  // Components for Query Management

  QueryWriteRespondToQueryComponent,
  QueryWriteRaiseQueryComponent,
  QueryCaseDetailsHeaderComponent,
  QueryCheckYourAnswersComponent,
  QueryWriteAddDocumentsComponent,
  QueryWriteDateInputComponent,
  QualifyingQuestionOptionsComponent,
  QualifyingQuestionDetailComponent,
  QueryEventCompletionComponent,
  QueryConfirmationComponent,
  CloseQueryComponent,

  // Case event completion
  CaseEventCompletionComponent,
  CaseEventCompletionTaskCancelledComponent,
  CaseEventCompletionTaskReassignedComponent
];

@NgModule({
  imports: [
    ReadFieldServicesModule,
    HistoryReadModule,
    QueryReadModule,
    LinkedCasesReadModule,
    FlagsReadModule,
    FileViewReadModule,
    PaymentReadModule,
    FieldReadModule,
    CommonModule,
    RouterModule,
    FormsModule,
    ReactiveFormsModule,
    CaseEditDataModule,
    PaletteUtilsModule,
    PipesModule,
    BannersModule,
    HeadersModule,
    FootersModule,
    BodyModule,
    FormModule,
    TabsModule,
    LabelSubstitutorModule,
    TranslatedMarkdownModule,
    MarkdownModule.forChild(),
    NgxMatDatepickerActions,
    NgxMatDatepickerApply,
    NgxMatDatepickerInput,
    NgxMatDatepickerToggle,
    NgxMatDatetimepicker,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    MatAutocompleteModule,
    CdkTreeModule,
    OverlayModule,

    RpxTranslationModule.forChild(),
    CdkTreeModule,
    OverlayModule,
    MatDialogModule,
    LoadingModule,
    MarkdownComponentModule,
    ErrorsModule,
    NgxEditorModule.forChild({
      locals: {
        bold: 'Bold',
        italic: 'Italic',
        underline: 'Underline',
        ordered_list: 'Ordered List',
        bullet_list: 'Bullet List',
        indent: 'Increase Indent',
        outdent: 'Decrease Indent',
        undo: 'Undo',
        redo: 'Redo'
      }
    })
  ],
  declarations: [
    DocumentUrlPipe,
    LanguageInterpreterDisplayPipe,
    ManageCaseFlagsLabelDisplayPipe,
    UpdateFlagTitleDisplayPipe,
    ...PALETTE_COMPONENTS
  ],
  exports: [
    HistoryReadModule,
    QueryReadModule,
    LinkedCasesReadModule,
    FlagsReadModule,
    FileViewReadModule,
    PaymentReadModule,
    FieldReadModule,
    NgxMatDatepickerActions,
    NgxMatDatepickerApply,
    NgxMatDatepickerInput,
    NgxMatDatetimepicker,
    TabsModule,
    PaletteUtilsModule,
    PipesModule,
    MarkdownComponentModule,
    ...PALETTE_COMPONENTS
  ],
  providers: [
    ChangeDetectorRef as Provider,
    CaseFlagRefdataService,
    CollectionCreateCheckerService,
    PaletteService,
    PALETTE_PROVIDER,
    FormValidatorsService,
    FileUploadStateService,
    FileUploadProgressGuard,
    LinkedCasesService,
    QualifyingQuestionService,
    QueryManagementUtils,
    QueryManagementService,
    {provide: MAT_DATE_LOCALE, useValue: 'en-GB'}
  ],
  schemas: [CUSTOM_ELEMENTS_SCHEMA]
})
export class PaletteModule {
}
