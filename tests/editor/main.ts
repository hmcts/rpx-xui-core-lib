import { mountFlagWriterHost } from './flag-writer-host';
import { mountFlagWriterStepsHost } from './flag-writer-steps-host';
import { mountPaymentReadHost, paymentReadResponseApplied, refreshPaymentReadHost } from './payment-read-host';
import { createCaseFlagsReadHost } from './case-flags-read-host';
import { createLauncherHistoryHost } from './launcher-history-host';
import { createCaseEditFormValidationHost, detectCaseEditFormChanges, readConditionalFieldHidden, readEditorFormValue } from './case-edit-form-validation-host';
import '@angular/compiler';
import { NgModule, provideZonelessChangeDetection } from '@angular/core';
import { getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { createRichTextHost, readRichTextSetValueId, readRichTextValue, setRichTextValue } from './rich-text-host';
import { createDatetimeToggleHost, refreshDatetimeToggleHost } from './datetime-toggle-host';
import { createDialog } from './collection-dialog-host';
import { createCaseFlagHost, readCaseFlagSelection, readCaseFlagState } from './case-flags-host';
import { alignCaseViewerTabFromFragment, caseViewerUsesNoopNgZone, createCaseAccessOutcomeHost, createCaseFlagsBannerHost, createPvpCollectionBannerHost, createCaseViewerFullAccessHost, createCaseViewerHost, createCaseViewerNotifierHost, emitCaseViewerDetails, notifyCaseViewerCallbackErrors, readCaseViewerRequestUrl, readCaseViewerTabScrollDistance } from './case-viewer-host';
import { createDocumentUploadHost, readDocumentUploadState, resolveDocumentUpload } from './document-upload-host';
import { createLinkedCasesBackHost, createLinkedCasesHost, createUnlinkJourneyHost, readLinkedCasesBackNavigation, readLinkedCasesState, readUnlinkJourneyState, reloadLinkedCases } from './linked-cases-host';
import { createErrorSummaryHost, readErrorSummaryRouterUrl } from './error-summary-host';
import { createMultipleTasksEventStartHost, createNoTasksEventStartHost } from './event-start-host';
import { createStaffUserIdentityHost } from './user-identity-host';
import { createReadUserFieldsHost } from './read-user-fields-host';
import { createReadPrimitivesHost, readReadPrimitivesFormValue, readReadPrimitivesYesNoFormatCalls } from './read-primitives-host';
import { createCaseCreateHost, readCaseCreateState, resolveCaseCreateTrigger } from './case-create-lifecycle-host';
import { createCancelledEventCompletionHost, readCancelledEventCompletionState } from './cancelled-task-host';
import { createFileViewReadHost } from './file-view-read-host';
import { createWizardSubmissionHost, readWizardSubmissionState, holdWizardSubmission, completeWizardSubmission } from './wizard-submission-host';
import { createDocumentViewerHost, destroyDocumentViewerHost, failDocumentViewerCaseView, readDocumentViewerRequestCount, resolveDocumentViewerCaseView } from './document-viewer-host';
import { createCasePrinterHost } from './case-printer-host';
import { createLinkedCaseWriterHost, readLinkedCaseWriterState } from './linked-case-writer-host';

@NgModule({ providers: [provideZonelessChangeDetection()] })
class ZonelessHostTestingModule {}

getTestBed().initTestEnvironment([BrowserTestingModule, ZonelessHostTestingModule], platformBrowserTesting(), {
  errorOnUnknownElements: true,
  errorOnUnknownProperties: true,
  teardown: { destroyAfterEach: true }
});

Object.assign(globalThis, {
  createLinkedCaseWriterHost,
  readLinkedCaseWriterState,
  createWizardSubmissionHost,
  readWizardSubmissionState,
  holdWizardSubmission,
  completeWizardSubmission,
  createRichTextHost: async (preexistingControl?: boolean, initialValue?: string, reuseParentFormGroup?: boolean) => { await createRichTextHost(preexistingControl, initialValue, reuseParentFormGroup); return true; },
  readRichTextValue,
  readRichTextSetValueId,
  setRichTextValue,
  createDatetimeToggleHost: async () => { await createDatetimeToggleHost(); return true; },
  refreshDatetimeToggleHost,
  createDialogCloseHost: async (index: number) => { await createDialog(index); return true; },
  mountFlagWriterHost,
  mountFlagWriterStepsHost,
  mountPaymentReadHost,
  refreshPaymentReadHost,
  paymentReadResponseApplied,
  createCaseFlagsReadHost,
  createLauncherHistoryHost,
  createCaseEditFormValidationHost,
  detectCaseEditFormChanges,
  readConditionalFieldHidden,
  readEditorFormValue,
  createCaseFlagHost: async (persistedStatus?: string) => { await createCaseFlagHost(persistedStatus); return true; },
  readCaseFlagSelection,
  readCaseFlagState,
  createCaseViewerHost,
  createCaseViewerFullAccessHost,
  createCaseFlagsBannerHost,
  createPvpCollectionBannerHost,
  alignCaseViewerTabFromFragment,
  caseViewerUsesNoopNgZone,
  readCaseViewerTabScrollDistance,
  notifyCaseViewerCallbackErrors,
  createCaseViewerNotifierHost,
  createCaseAccessOutcomeHost,
  emitCaseViewerDetails,
  readCaseViewerRequestUrl,
  createDocumentUploadHost,
  readDocumentUploadState,
  resolveDocumentUpload,
  createLinkedCasesHost,
  readLinkedCasesState,
  reloadLinkedCases,
  createLinkedCasesBackHost,
  readLinkedCasesBackNavigation,
  createUnlinkJourneyHost,
  readUnlinkJourneyState,
  createErrorSummaryHost,
  readErrorSummaryRouterUrl,
  createNoTasksEventStartHost,
  createMultipleTasksEventStartHost,
  createStaffUserIdentityHost,
  createReadUserFieldsHost,
  createReadPrimitivesHost,
  readReadPrimitivesFormValue,
  readReadPrimitivesYesNoFormatCalls,
  createCaseCreateHost,
  readCaseCreateState,
  resolveCaseCreateTrigger,
  createCancelledEventCompletionHost,
  readCancelledEventCompletionState,
  createFileViewReadHost,
  createDocumentViewerHost,
  createCasePrinterHost,
  destroyDocumentViewerHost,
  failDocumentViewerCaseView,
  readDocumentViewerRequestCount,
  resolveDocumentViewerCaseView
});

if (new URLSearchParams(location.search).has('file-view-read')) {
  void createFileViewReadHost();
}
