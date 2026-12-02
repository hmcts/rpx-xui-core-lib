import { FormGroup } from '@angular/forms';
import { Subscription, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { WriteDocumentFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/document/write-document-field.component';
import { FileUploadStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/document/file-upload-state.service';

export const registered = true;

function createDocumentField(options: {
  secureMode?: boolean;
  uploadError?: { status: number; error?: string };
} = {}) {
  const uploadFile = vi.fn(() => throwError(() => options.uploadError ?? { status: 503 }));
  const uploadState = new FileUploadStateService();
  const component = new WriteDocumentFieldComponent(
    { logMessage: vi.fn() } as never,
    {} as never,
    {
      parseCaseInfo: (): null => null,
      isDocumentSecureModeEnabled: () => options.secureMode ?? false,
      uploadFile
    } as never,
    {} as never,
    uploadState,
    {} as never,
    { getItem: (): null => null } as never
  );
  component.caseField = {
    id: 'supportingDocument',
    label: 'Supporting document',
    display_context: 'OPTIONAL',
    value: null,
    field_type: { regular_expression: '\\.pdf$' }
  } as never;
  component.formGroup = new FormGroup({});
  component.fileSecureModeOn = options.secureMode ?? false;
  return { component, uploadFile, uploadState };
}

describe('Document field reachable behavior branches', () => {
  it('shows the required-file message when a mandatory field is validated without an uploaded document', () => {
    const { component } = createDocumentField();
    component.caseField.display_context = 'MANDATORY';
    component.ngOnInit();

    component.fileValidationsOnTab();

    expect(component.valid).toBe(false);
    expect(component.fileUploadMessages).toBe(WriteDocumentFieldComponent.UPLOAD_ERROR_FILE_REQUIRED);
  });

  it('resets an optional selected file when the picker change contains no file', () => {
    const { component } = createDocumentField();
    component.selectedFile = new File(['previous'], 'previous.pdf');
    component.valid = false;

    component.fileChangeEvent({ target: { files: [] } });

    expect(component.selectedFile).toBeNull();
    expect(component.valid).toBe(true);
  });

  it.each([
    ['a regular 422 response', false, 422, 'Document rejected', 'Document rejected'],
    ['a secure 500 response', true, 500, 'Upload failed: {"error":"Secure scan rejected"}<', 'Secure scan rejected'],
    ['a 429 response', false, 429, 'Too many requests', 'Too many requests'],
    ['an unclassified response', false, 503, undefined, WriteDocumentFieldComponent.ERROR_UPLOADING_FILE]
  ])('shows the appropriate message for %s', (_caseName, secureMode, status, error, expectedMessage) => {
    const { component, uploadFile, uploadState } = createDocumentField({
      secureMode: secureMode as boolean,
      uploadError: { status: status as number, error: error as string | undefined }
    });

    // No file filter means the picker accepts the selected file and the service response drives the UI.
    component.fileChangeEvent({ target: { files: [new File(['content'], 'case-note.pdf')] } });

    expect(uploadFile).toHaveBeenCalledOnce();
    expect(component.fileUploadMessages).toBe(expectedMessage);
    expect(component.valid).toBe(false);
    expect(uploadState.isUploadInProgress()).toBe(false);
  });

  it('releases optional dialog, notifier and jurisdiction subscriptions on destroy', () => {
    const { component } = createDocumentField();
    component.dialogSubscription = new Subscription();
    component.caseNotifierSubscription = new Subscription();
    component.jurisdictionSubs = new Subscription();
    const subscriptions = [component.dialogSubscription, component.caseNotifierSubscription, component.jurisdictionSubs];

    component.ngOnDestroy();

    expect(subscriptions.every((subscription) => subscription.closed)).toBe(true);
  });
});
