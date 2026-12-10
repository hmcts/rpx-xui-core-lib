import { CommonModule } from '@angular/common';
import { Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadDocumentFieldComponent, WindowService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { of, Subject, throwError } from 'rxjs';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { WriteDocumentFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/document/write-document-field.component';
import { FileUploadStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/document/file-upload-state.service';
import { CaseNotifier } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case.notifier';
import { DocumentManagementService } from '../../projects/core-lib/case/editor-source/lib/shared/services/document-management/document-management.service';
import { JurisdictionService } from '../../projects/core-lib/case/editor-source/lib/shared/services/jurisdiction/jurisdiction.service';
import { SessionStorageService } from '../../projects/core-lib/case/editor-source/lib/shared/services/session';
import { DocumentData } from '../../projects/core-lib/case/editor-source/lib/shared/domain/document/document-data.model';

@Pipe({ name: 'ccdFieldLabel', standalone: false })
class FieldLabelStub implements PipeTransform {
  transform(field: { label?: string }): string { return field.label ?? ''; }
}

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: string): string { return value; }
}

let fixture: ReturnType<typeof TestBed.createComponent<WriteDocumentFieldComponent>>;
let uploadCount = 0;
let uploadState = new FileUploadStateService();
let uploadPayload: FormData | null = null;
let controlledUploads: Subject<DocumentData>[] = [];

export async function createDocumentUploadHost(controlled = false, scenario?: 'replacement' | 'secure') {
  const secure = scenario === 'secure';
  TestBed.resetTestingModule();
  uploadCount = 0;
  uploadState = new FileUploadStateService();
  uploadPayload = null;
  controlledUploads = [];

  const documentManagement = {
    parseCaseInfo: () => ({ caseType: 'civil', jurisdiction: 'family', caseId: 'CASE-123' }),
    isDocumentSecureModeEnabled: () => secure,
    uploadFile: (data: FormData) => {
      uploadCount += 1;
      uploadPayload = data;
      if (controlled) {
        const upload = new Subject<DocumentData>();
        controlledUploads.push(upload);
        return upload;
      }
      const file = data.get('files');
      if (scenario && file instanceof File && file.name === 'failed.pdf') {
        return throwError(() => secure
          ? { status: 500, error: 'secure service: {"error":"Secure upload rejected"}<EOL>.' }
          : { status: 502 });
      }
      const originalDocumentName = file instanceof File ? file.name : 'notice.pdf';
      const document = {
        originalDocumentName,
        _links: { self: { href: '/documents/1' }, binary: { href: '/documents/1/binary' } }
      };
      return secure
        ? of({ documents: [{ ...document, hashToken: 'secure-hash' }] })
        : of({ _embedded: { documents: [document] } });
    }
  };
  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [WriteDocumentFieldComponent, FieldLabelStub, TranslateStub, ReadDocumentFieldComponent],
    providers: [
      provideRouter([]),
      WindowService,
      { provide: CasesService, useValue: {} },
      { provide: AbstractAppConfig, useValue: { logMessage: (): void => undefined } },
      { provide: CaseNotifier, useValue: {} },
      { provide: DocumentManagementService, useValue: documentManagement },
      { provide: MatDialog, useValue: {} },
      { provide: FileUploadStateService, useValue: uploadState },
      { provide: JurisdictionService, useValue: {} },
      { provide: SessionStorageService, useValue: { getItem: (): string | null => null } }
    ]
  }).compileComponents();

  fixture = TestBed.createComponent(WriteDocumentFieldComponent);
  fixture.componentInstance.caseField = {
    id: 'supportingDocument',
    label: 'Supporting document',
    display_context: 'MANDATORY',
    value: scenario === 'replacement' ? {
      document_url: '/documents/initial',
      document_binary_url: '/documents/initial/binary',
      document_filename: 'initial.pdf'
    } : {},
    field_type: { regular_expression: '\\.pdf$' }
  } as unknown as typeof fixture.componentInstance.caseField;
  fixture.componentInstance.formGroup = new FormGroup({});
  document.body.appendChild(fixture.nativeElement);
  fixture.autoDetectChanges();
}

export function resolveDocumentUpload(uploadIndex: number, url: string, fileName: string) {
  controlledUploads[uploadIndex].next({
    documents: [],
    _embedded: { documents: [{
      originalDocumentName: fileName,
      _links: { self: { href: url }, binary: { href: `${url}/binary` } }
    }] }
  });
  controlledUploads[uploadIndex].complete();
}

export function readDocumentUploadState() {
  const file = uploadPayload?.get('files');
  const document = fixture.componentInstance.formGroup.get('supportingDocument');
  return {
    uploadCount,
    uploadInProgress: uploadState.isUploadInProgress(),
    activeUploadObservers: controlledUploads.map(upload => upload.observed),
    formErrors: fixture.componentInstance.formGroup.errors,
    documentValue: document?.value,
    caseFieldValue: fixture.componentInstance.caseField.value,
    uploadPayload: uploadPayload ? {
      fileName: file instanceof File ? file.name : null,
      classification: uploadPayload.get('classification'),
      caseTypeId: uploadPayload.get('caseTypeId'),
      jurisdictionId: uploadPayload.get('jurisdictionId')
    } : null
  };
}
