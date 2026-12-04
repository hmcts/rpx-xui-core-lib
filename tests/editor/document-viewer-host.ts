import { CaseField, CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadDocumentFieldComponent, DocumentManagementService, WindowService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { Subject } from 'rxjs';
import type { AbstractAppConfig, CaseView, HttpService, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';

let caseView: Subject<CaseView>;
let component: ReadDocumentFieldComponent;
let requestCount = 0;

export function createDocumentViewerHost(kind: 'pdf' | 'html' | 'unsafe' = 'pdf'): void {
  document.body.replaceChildren();
  caseView = new Subject<CaseView>();
  requestCount = 0;

  const documentValue = {
    document_filename: kind === 'html' || kind === 'unsafe' ? 'notice.html' : 'evidence.pdf',
    document_binary_url: kind === 'unsafe'
      ? 'https://evil.example/phishing.html'
      : 'https://dm-store-aat.service.core-compute-aat.internal/documents/document-123/binary',
    content_type: kind === 'html' || kind === 'unsafe' ? 'text/html' : 'application/pdf'
  };
  const appConfig = {
    getRemoteHrsUrl: () => '.*(\\/hearing-recordings)',
    getHrsUrl: () => '/hearing-recordings',
    getRemoteDocumentManagementUrl: () => '.*(\\/documents)',
    getDocumentManagementUrl: () => '/documents',
    getDocumentManagementUrlV2: () => '/documentsv2',
    getCdamExclusionList: () => 'LEGACY_CASE',
    getAnnotationApiUrl: () => '/em-anno',
    logMessage: (): void => {}
  } as unknown as AbstractAppConfig;
  const storage = { getItem: (key: string) => sessionStorage.getItem(key) } as unknown as SessionStorageService;
  const documentManagement = new DocumentManagementService({} as HttpService, appConfig, storage);
  const casesService = {
    getCaseViewV2: () => {
      requestCount += 1;
      return caseView.asObservable();
    }
  } as unknown as CasesService;
  const router = {
    createUrlTree: (_path: string[], options: { queryParams: { mvToken: string } }) => ({
      toString: () => `/media-viewer?mvToken=${encodeURIComponent(options.queryParams.mvToken)}`
    })
  };
  const route = { snapshot: { params: { cid: 'case-123' } } };
  component = new ReadDocumentFieldComponent(
    new WindowService(), documentManagement, router as never, route as never, casesService
  );
  component.caseField = Object.assign(new CaseField(), { value: documentValue });

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = `Open ${documentValue.document_filename}`;
  button.addEventListener('click', () => component.showMediaViewer());
  document.body.append(button);
}

export function resolveDocumentViewerCaseView(): void {
  caseView.next({
    case_id: 'case-123',
    case_type: { jurisdiction: { id: 'PUBLIC' } }
  } as CaseView);
  caseView.complete();
}

export function failDocumentViewerCaseView(): void {
  caseView.error(new Error('synthetic case lookup failure'));
}

export function readDocumentViewerRequestCount(): number {
  return requestCount;
}

export function destroyDocumentViewerHost(): void {
  component?.ngOnDestroy();
}
