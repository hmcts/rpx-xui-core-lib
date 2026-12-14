import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { CaseField, CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DocumentManagementService, ReadDocumentFieldComponent, WindowService } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

@Component({
  selector: 'test-document-reader-host',
  template: '<ccd-read-document-field [caseField]="caseField" [formGroup]="formGroup" />',
  standalone: false
})
class DocumentReaderHost {
  caseField = Object.assign(new CaseField(), {
    id: 'Document',
    label: 'Document',
    value: { document_filename: 'notice.pdf', document_binary_url: '/documents/notice' }
  });

  formGroup = new FormGroup({});
}

let fixture: ComponentFixture<DocumentReaderHost> | undefined;
let host: DocumentReaderHost;
const windowService = {
  openOnNewTab: vi.fn(),
  openOnNewTabWithMessage: vi.fn(),
  openOnNewTabWithDeferredMessage: vi.fn(),
  alert: vi.fn()
};
const router = { createUrlTree: vi.fn(() => ({ toString: () => '/media-viewer?mvToken=test-token' })) };

beforeEach(async () => {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [DocumentReaderHost, ReadDocumentFieldComponent],
    providers: [
      { provide: WindowService, useValue: windowService },
      { provide: DocumentManagementService, useValue: {
        getDocumentBinaryUrl: vi.fn(() => '/documents/notice'),
        isHtmlDocument: vi.fn(() => false),
        getMediaViewerInfo: vi.fn(() => 'media-viewer-payload')
      } },
      { provide: Router, useValue: router },
      { provide: ActivatedRoute, useValue: { snapshot: { params: {} } } },
      { provide: CasesService, useValue: { getCaseViewV2: vi.fn() } }
    ]
  }).compileComponents();

  fixture = TestBed.createComponent(DocumentReaderHost);
  host = fixture.componentInstance;
});

afterEach(() => {
  try {
    fixture?.destroy();
  } finally {
    fixture = undefined;
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  }
});

describe('Document reader rendered parity', () => {
  it('renders the filename as a clickable button, registers its value, and delegates the click', async () => {
    fixture!.detectChanges();
    const button = fixture!.debugElement.query(By.css('button.govuk-js-link'));

    expect(button.nativeElement.textContent.trim()).toBe('notice.pdf');
    expect(host.formGroup.get('Document')?.value).toEqual(host.caseField.value);

    await userEvent.click(button.nativeElement);

    expect(windowService.openOnNewTabWithMessage).toHaveBeenCalledOnce();
    expect(windowService.openOnNewTabWithMessage).toHaveBeenCalledWith(
      '/media-viewer?mvToken=test-token', 'media-viewer-payload', expect.any(String)
    );
  });

  it('renders no button or text for a null document value', () => {
    host.caseField.value = null;
    fixture!.detectChanges();

    expect(fixture!.nativeElement.querySelector('button')).toBeNull();
    expect(fixture!.nativeElement.textContent.trim()).toBe('');
  });

  it('renders no button or text for an undefined document value', () => {
    host.caseField.value = undefined;
    fixture!.detectChanges();

    expect(fixture!.nativeElement.querySelector('button')).toBeNull();
    expect(fixture!.nativeElement.textContent.trim()).toBe('');
  });
});
