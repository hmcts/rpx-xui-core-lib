import { ActivatedRoute, Router } from '@angular/router';
import { Observable, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseField, CasesService, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadDocumentFieldComponent, DocumentManagementService, WindowService } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

function createReader({ caseId, caseView$ = of({ case_id: 'case-1', case_type: { jurisdiction: { id: 'PUBLIC' } } }) }:
  { caseId?: string; caseView$?: Observable<unknown> } = {}) {
  const windowService = {
    openOnNewTab: vi.fn(),
    openOnNewTabWithMessage: vi.fn()
  };
  const documentManagement = {
    getDocumentBinaryUrl: vi.fn((document: { document_binary_url?: string }) => document.document_binary_url ?? ''),
    isHtmlDocument: vi.fn(() => false),
    getMediaViewerInfo: vi.fn((document: object) => JSON.stringify(document))
  };
  const router = {
    createUrlTree: vi.fn(() => ({ toString: () => '/media-viewer?mvToken=reader-token' }))
  };
  const route = { snapshot: { params: caseId ? { cid: caseId } : {} } };
  const casesService = { getCaseViewV2: vi.fn(() => caseView$) };
  const component = new ReadDocumentFieldComponent(
    windowService as unknown as WindowService,
    documentManagement as unknown as DocumentManagementService,
    router as unknown as Router,
    route as unknown as ActivatedRoute,
    casesService as unknown as CasesService
  );
  component.caseField = { value: { document_filename: 'notice.pdf', document_binary_url: '/documents/notice' } } as CaseField;
  return { component, windowService, documentManagement, router, casesService };
}

describe('Document viewer migration contract', () => {
  afterEach(() => vi.restoreAllMocks());

  it('opens allowlisted HTML documents directly and does not send them to Media Viewer', () => {
    const { component, windowService, documentManagement } = createReader();
    documentManagement.isHtmlDocument.mockReturnValue(true);

    component.openMediaViewer(component.caseField.value);

    expect(windowService.openOnNewTab).toHaveBeenCalledWith('/documents/notice');
    expect(windowService.openOnNewTabWithMessage).not.toHaveBeenCalled();
    expect(documentManagement.getMediaViewerInfo).not.toHaveBeenCalled();
  });

  it('hands non-HTML documents to Media Viewer with the generated token and payload', () => {
    const { component, windowService, documentManagement, router } = createReader();
    vi.spyOn(FieldsUtils, 'createToken').mockReturnValue('reader-token');

    component.openMediaViewer(component.caseField.value);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/media-viewer'], { queryParams: { mvToken: 'reader-token' } });
    expect(documentManagement.getMediaViewerInfo).toHaveBeenCalledWith(component.caseField.value);
    expect(windowService.openOnNewTabWithMessage).toHaveBeenCalledWith(
      '/media-viewer?mvToken=reader-token', JSON.stringify(component.caseField.value), 'reader-token'
    );
  });

  it('adds case identity from the case view before handing a document to Media Viewer', () => {
    const { component, documentManagement, casesService } = createReader({ caseId: 'case-1' });

    component.showMediaViewer();

    expect(casesService.getCaseViewV2).toHaveBeenCalledWith('case-1');
    expect(documentManagement.getMediaViewerInfo).toHaveBeenCalledWith({
      ...component.caseField.value, id: 'case-1', jurisdiction: 'PUBLIC'
    });
  });

  it('does not open a viewer when the document value is absent', () => {
    const { component, windowService } = createReader();
    component.caseField = { value: null } as CaseField;

    component.showMediaViewer();

    expect(windowService.openOnNewTab).not.toHaveBeenCalled();
    expect(windowService.openOnNewTabWithMessage).not.toHaveBeenCalled();
  });

  it('unsubscribes a pending case-view request when destroyed', () => {
    const caseView$ = new Subject<never>();
    const { component } = createReader({ caseId: 'case-1', caseView$ });
    component.showMediaViewer();
    const subscription = component.caseViewSubscription;

    component.ngOnDestroy();

    expect(subscription.closed).toBe(true);
  });
});
