import { ActivatedRoute, Router } from '@angular/router';
import { Observable, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseField, CasesService, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadDocumentFieldComponent, DocumentManagementService, WindowService } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

function createReader({ caseId, caseView$ = of({ case_id: 'case-1', case_type: { jurisdiction: { id: 'PUBLIC' } } }) }:
  { caseId?: string; caseView$?: Observable<unknown> } = {}) {
  const deferredHandoff = { deliver: vi.fn(), cancel: vi.fn() };
  const windowService = {
    openOnNewTab: vi.fn(),
    openOnNewTabWithMessage: vi.fn(),
    openOnNewTabWithDeferredMessage: vi.fn<WindowService['openOnNewTabWithDeferredMessage']>(() => deferredHandoff),
    alert: vi.fn()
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
  return { component, windowService, documentManagement, router, casesService, deferredHandoff };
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

  it('opens the viewer before the case request resolves and sends case identity when it does', () => {
    const caseView$ = new Subject<unknown>();
    const { component, documentManagement, casesService, windowService, deferredHandoff } = createReader({ caseId: 'case-1', caseView$ });

    component.showMediaViewer();

    expect(windowService.openOnNewTabWithDeferredMessage).toHaveBeenCalledOnce();
    expect(casesService.getCaseViewV2).toHaveBeenCalledWith('case-1');
    expect(deferredHandoff.deliver).not.toHaveBeenCalled();
    caseView$.next({ case_id: 'case-1', case_type: { jurisdiction: { id: 'PUBLIC' } } });
    caseView$.complete();

    expect(documentManagement.getMediaViewerInfo).toHaveBeenCalledWith({
      ...component.caseField.value, id: 'case-1', jurisdiction: 'PUBLIC'
    });
    expect(deferredHandoff.deliver).toHaveBeenCalledOnce();
  });

  it('closes the pending viewer and reports a failed case lookup', () => {
    const caseView$ = new Subject<unknown>();
    const { component, deferredHandoff, windowService } = createReader({ caseId: 'case-1', caseView$ });

    component.showMediaViewer();
    caseView$.error(new Error('case lookup failed'));

    expect(deferredHandoff.cancel).toHaveBeenCalledOnce();
    expect(windowService.alert).toHaveBeenCalledOnce();
  });

  it('does not start another popup or case request while a lookup is pending', () => {
    const caseView$ = new Subject<unknown>();
    const { component, casesService, windowService } = createReader({ caseId: 'case-1', caseView$ });

    component.showMediaViewer();
    component.showMediaViewer();

    expect(casesService.getCaseViewV2).toHaveBeenCalledOnce();
    expect(windowService.openOnNewTabWithDeferredMessage).toHaveBeenCalledOnce();
  });

  it('opens allowlisted HTML directly without requesting case details', () => {
    const { component, casesService, documentManagement, windowService } = createReader({ caseId: 'case-1' });
    documentManagement.isHtmlDocument.mockReturnValue(true);

    component.showMediaViewer();

    expect(casesService.getCaseViewV2).not.toHaveBeenCalled();
    expect(windowService.openOnNewTab).toHaveBeenCalledWith('/documents/notice');
    expect(windowService.openOnNewTabWithDeferredMessage).not.toHaveBeenCalled();
  });

  it('does not start the case request when the browser blocks the viewer popup', () => {
    const { component, casesService, windowService } = createReader({ caseId: 'case-1' });
    windowService.openOnNewTabWithDeferredMessage.mockReturnValue(null);

    component.showMediaViewer();

    expect(windowService.alert).toHaveBeenCalledOnce();
    expect(casesService.getCaseViewV2).not.toHaveBeenCalled();
  });

  it('closes the reserved viewer if the component is destroyed before the request finishes', () => {
    const caseView$ = new Subject<unknown>();
    const { component, deferredHandoff } = createReader({ caseId: 'case-1', caseView$ });
    component.showMediaViewer();

    component.ngOnDestroy();

    expect(deferredHandoff.cancel).toHaveBeenCalledOnce();
  });

  it('does not open a viewer when the document URL cannot be validated', () => {
    const { component, documentManagement, windowService } = createReader();
    documentManagement.getDocumentBinaryUrl.mockReturnValue('');

    component.openMediaViewer(component.caseField.value);

    expect(windowService.alert).toHaveBeenCalledOnce();
    expect(windowService.openOnNewTab).not.toHaveBeenCalled();
    expect(windowService.openOnNewTabWithMessage).not.toHaveBeenCalled();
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
    const { component, deferredHandoff } = createReader({ caseId: 'case-1', caseView$ });
    component.showMediaViewer();
    const subscription = component.caseViewSubscription;

    component.ngOnDestroy();

    expect(subscription.closed).toBe(true);
    expect(deferredHandoff.cancel).toHaveBeenCalledOnce();
  });
});
