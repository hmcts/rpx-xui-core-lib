import { describe, expect, it, vi, type Mock } from 'vitest';
import { Subject, of, throwError } from 'rxjs';
import { OverlayModule } from '@angular/cdk/overlay';
import { CdkTreeModule } from '@angular/cdk/tree';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { ChangeDetectorRef, createEnvironmentInjector, ElementRef, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { AbstractAppConfig, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CaseFileViewFieldComponent,
  CaseFileViewFolderDocumentActionsComponent,
  CaseFileViewFolderSortComponent,
  CaseFileViewFolderToggleComponent,
  CaseFileViewFolderComponent,
  CaseFileViewFolderSelectorComponent,
  CaseFileViewOverlayMenuComponent
} from '@hmcts/rpx-xui-core-lib/case/file-view-read';
import {
  CategoriesAndDocuments,
  CaseFileViewCategory,
  CaseFileViewDocument,
  CaseFileViewSortColumns,
  DatePipe,
  DocumentManagementService,
  DocumentTreeNode,
  DocumentTreeNodeType,
  WindowService
} from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

class FakeMediaViewerComponent {}
class FakeMediaViewerModule {}
type MediaViewerLoadResult = { componentType: typeof FakeMediaViewerComponent; moduleType: typeof FakeMediaViewerModule };

const document = (filename: string, uploaded: string, contentType = 'application/pdf') => {
  const value = new CaseFileViewDocument();
  value.document_filename = filename;
  value.document_binary_url = `https://documents.example/${filename}`;
  value.attribute_path = 'case.documents';
  value.upload_timestamp = uploaded;
  value.content_type = contentType;
  return value;
};

const category = (
  name: string,
  order: number,
  documents: CaseFileViewDocument[] = [],
  subCategories: CaseFileViewCategory[] = []
) => {
  const value = new CaseFileViewCategory();
  value.category_id = name.toLowerCase();
  value.category_name = name;
  value.category_order = order;
  value.documents = documents;
  value.sub_categories = subCategories;
  return value;
};

function createComponent() {
  const windowService = {
    openOnNewTab: vi.fn(),
    openOnNewTabWithMessage: vi.fn(),
    alert: vi.fn()
  };
  const router = {
    createUrlTree: vi.fn((_commands: string[], options: { queryParams: { mvToken: string } }) => ({
      toString: () => `/media-viewer?mvToken=${options.queryParams.mvToken}`
    }))
  };
  const documentManagementService = {
    isHtmlDocument: vi.fn(() => false),
    getDocumentBinaryUrl: vi.fn(() => 'https://documents.example/document.html'),
    getMediaViewerInfo: vi.fn(() => 'media-viewer-payload')
  };
  const dialog = { open: vi.fn() };
  const component = new CaseFileViewFolderComponent(
    windowService as unknown as WindowService,
    router as unknown as ConstructorParameters<typeof CaseFileViewFolderComponent>[1],
    documentManagementService as unknown as DocumentManagementService,
    dialog as unknown as ConstructorParameters<typeof CaseFileViewFolderComponent>[3]
  );
  return { component, windowService, router, documentManagementService, dialog };
}

function fixture() {
  const nested = category('Nested', 1, [document('needle-evidence.pdf', '2025-01-02T00:00:00.000Z')]);
  const alpha = category('Alpha', 2, [
    document('later.pdf', '2025-01-04T00:00:00.000Z'),
    document('earlier.html', '2025-01-01T00:00:00.000Z', 'text/html')
  ], [nested]);
  const beta = category('Beta', 1, [document('beta.pdf', '2025-01-03T00:00:00.000Z')]);
  const data = new CategoriesAndDocuments();
  data.categories = [alpha, beta];
  data.uncategorised_documents = [document('uncategorised.pdf', '2025-01-05T00:00:00.000Z')];
  return { data, alpha, beta, nested };
}

function createCaseFileReader(nativeElement = globalThis.document.createElement('div'), moveResult = of(true), categoriesResult = of({ case_version: 4 })) {
  const route = { snapshot: { paramMap: { get: () => 'case-1' } } };
  const caseFileViewService = {
    getCategoriesAndDocuments: vi.fn(() => categoriesResult),
    updateDocumentCategory: vi.fn(() => moveResult)
  };
  const documentManagementService = {
    isHtmlDocument: vi.fn(() => false),
    getDocumentBinaryUrl: vi.fn(() => 'https://documents.example/notice.html'),
    getMediaViewerInfo: vi.fn((value: object) => JSON.stringify(value))
  };
  const loadingService = { register: vi.fn(() => 'loading-token'), unregister: vi.fn() };
  const sessionStorageService = { getItem: vi.fn((key: string) => key === 'userDetails' ? '{"roles":["caseworker"]}' : null) };
  const windowService = { openOnNewTab: vi.fn(), openOnNewTabWithMessage: vi.fn() };
  const caseNotifier = { cachedCaseView: { case_type: { jurisdiction: { id: 'PUBLIC' } } } };
  const abstractConfig = { getIcpJurisdictions: vi.fn(() => ['PUBLIC']) };
  const changeDetectorRef = { markForCheck: vi.fn(), detectChanges: vi.fn() };
  const componentRef = { setInput: vi.fn() };
  const mediaViewerHost = { clear: vi.fn(), createComponent: vi.fn(() => componentRef) };
  const mediaViewerModuleService = {
    loadMediaViewer: vi.fn<() => Promise<MediaViewerLoadResult>>(() => Promise.resolve({ componentType: FakeMediaViewerComponent, moduleType: FakeMediaViewerModule })),
    getModuleRef: vi.fn(() => ({}) as never)
  };
  const injector = createEnvironmentInjector(
    [{ provide: ChangeDetectorRef, useValue: changeDetectorRef }],
    TestBed.inject(EnvironmentInjector)
  );
  const component = runInInjectionContext(injector, () => new CaseFileViewFieldComponent(
    { nativeElement } as never, route as never, caseFileViewService as never, documentManagementService as never,
    loadingService as never, sessionStorageService as never, windowService as never, caseNotifier as never, abstractConfig as never,
    changeDetectorRef as never, mediaViewerModuleService as never
  ));
  injector.destroy();
  (component as unknown as { mediaViewerHost: typeof mediaViewerHost }).mediaViewerHost = mediaViewerHost;
  component.caseField = { acls: [{ role: 'caseworker', update: true }] } as never;
  return { component, caseFileViewService, documentManagementService, loadingService, sessionStorageService, windowService, caseNotifier, abstractConfig, changeDetectorRef, mediaViewerHost, componentRef };
}

function createLazyMediaViewerReader(loadMediaViewer: Mock<() => Promise<MediaViewerLoadResult>> = vi.fn<() => Promise<MediaViewerLoadResult>>(() => Promise.resolve({
  componentType: FakeMediaViewerComponent,
  moduleType: FakeMediaViewerModule
}))) {
  const reader = createCaseFileReader();
  const getModuleRef = vi.fn(() => ({ marker: 'viewer-module' }) as never);
  (reader.component as unknown as { mediaViewerModuleService: { loadMediaViewer: typeof loadMediaViewer; getModuleRef: typeof getModuleRef } }).mediaViewerModuleService = {
    loadMediaViewer,
    getModuleRef
  };
  reader.component.caseId = 'case-123';
  reader.component.icpEnabled = true;
  reader.component.icp_jurisdictions = [];
  return { ...reader, loadMediaViewer, getModuleRef, setInput: reader.componentRef.setInput };
}

function mediaViewerDocument(filename: string, contentType = 'application/pdf'): DocumentTreeNode {
  return Object.assign(new DocumentTreeNode(), {
    document_binary_url: `https://documents.example/${filename}`,
    document_filename: filename,
    content_type: contentType
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => { resolve = complete; });
  return { promise, resolve };
}

describe('Migrated case-file folder', () => {
  it('renders folders after the categories arrive asynchronously', async () => {
    const categories = new Subject<CategoriesAndDocuments>();
    await TestBed.configureTestingModule({
      declarations: [
        CaseFileViewFolderComponent,
        CaseFileViewFolderDocumentActionsComponent,
        CaseFileViewFolderSortComponent,
        CaseFileViewFolderToggleComponent,
        CaseFileViewOverlayMenuComponent,
        DatePipe
      ],
      imports: [CommonModule, ReactiveFormsModule, CdkTreeModule, OverlayModule],
      providers: [
        provideRouter([]),
        FormatTranslatorService,
        { provide: AbstractAppConfig, useValue: {} },
        { provide: WindowService, useValue: {} },
        { provide: DocumentManagementService, useValue: {} },
        { provide: MatDialog, useValue: {} }
      ]
    }).compileComponents();
    const view = TestBed.createComponent(CaseFileViewFolderComponent);
    view.componentRef.setInput('categoriesAndDocuments', categories.asObservable());
    await view.whenStable();
    const element = view.nativeElement as HTMLElement;
    expect(element.querySelector('[role="tree"]')).toBeNull();

    categories.next(fixture().data);
    await view.whenStable();

    const treeText = element.querySelector('[role="tree"]')?.textContent ?? '';
    expect(treeText).toContain('Alpha');
    expect(treeText).toContain('Beta');
  });

  it('maps ordered categories, nested documents and uncategorised document metadata', () => {
    const { component } = createComponent();
    const { data } = fixture();
    component.categoriesAndDocuments = of(data);
    component.ngOnInit();

    expect(component.nestedDataSource.map(node => node.name)).toEqual(['Beta', 'Alpha', 'Uncategorised documents']);
    const alpha = component.nestedDataSource[1];
    expect(alpha.type).toBe(DocumentTreeNodeType.FOLDER);
    expect(alpha.children!.map(node => node.name)).toEqual(['Nested', 'later.pdf', 'earlier.html']);
    expect(alpha.children![0].children![0]).toMatchObject({
      type: DocumentTreeNodeType.DOCUMENT,
      document_filename: 'needle-evidence.pdf',
      document_binary_url: 'https://documents.example/needle-evidence.pdf',
      content_type: 'application/pdf',
      attribute_path: 'case.documents'
    });
    expect(component.nestedDataSource[2].children![0].upload_timestamp)
      .toBe('2025-01-05T00:00:00.000Z');
    expect(component.documentCount).toBe(5);
  });

  it('filters recursively without mutating the source tree and expands matching paths', () => {
    const { component } = createComponent();
    component.categoriesAndDocuments = of(fixture().data);
    component.ngOnInit();
    const originalAlpha = component.documentTreeData.find(node => node.name === 'Alpha');
    const originalChildren = [...originalAlpha!.children!];

    component.documentSearchFormControl.setValue('NEEDLE');

    expect(component.nestedDataSource.map(node => node.name)).toEqual(['Alpha']);
    expect(component.nestedDataSource[0].children!.map(node => node.name)).toEqual(['Nested']);
    expect(component.nestedDataSource[0].children![0].children!.map(node => node.name)).toEqual(['needle-evidence.pdf']);
    expect(originalAlpha!.children).toEqual(originalChildren);
    expect(component.nestedTreeControl.isExpanded(component.nestedDataSource[0])).toBe(true);
  });

  it('sorts document names in the requested direction and preserves expanded categories', () => {
    const { component } = createComponent();
    component.categoriesAndDocuments = of(fixture().data);
    component.ngOnInit();
    const alpha = component.nestedDataSource.find(node => node.name === 'Alpha')!;
    component.nestedTreeControl.expandDescendants(alpha);

    component.sortDataSourceAscending(CaseFileViewSortColumns.DOCUMENT_NAME);

    const sortedAlpha = component.nestedDataSource.find(node => node.name === 'Alpha')!;
    expect(sortedAlpha.children!.filter(node => node.type === DocumentTreeNodeType.DOCUMENT).map(node => node.name))
      .toEqual(['earlier.html', 'later.pdf']);
    expect(component.nestedTreeControl.isExpanded(sortedAlpha)).toBe(true);
    expect(component.nestedTreeControl.isExpanded(sortedAlpha.children!.find(node => node.name === 'Nested')!)).toBe(true);

    component.sortDataSourceDescending(CaseFileViewSortColumns.DOCUMENT_NAME);
    const descendingAlpha = component.nestedDataSource.find(node => node.name === 'Alpha')!;
    expect(descendingAlpha.children!.filter(node => node.type === DocumentTreeNodeType.DOCUMENT).map(node => node.name))
      .toEqual(['later.pdf', 'earlier.html']);
  });

  it('keeps selection and expansion attached to stable identities when names repeat', () => {
    const firstDocument = document('Statement.pdf', '2025-01-01T00:00:00.000Z');
    const secondDocument = document('Statement.pdf', '2025-01-02T00:00:00.000Z');
    secondDocument.document_binary_url = 'https://documents.example/second-statement.pdf';
    const firstFolder = category('Evidence', 1, [firstDocument], [category('Hearing bundle', 1)]);
    firstFolder.category_id = 'first-evidence';
    const secondFolder = category('Evidence', 2, [secondDocument], [category('Hearing bundle', 1)]);
    secondFolder.category_id = 'second-evidence';
    const categories = new CategoriesAndDocuments();
    categories.categories = [firstFolder, secondFolder];
    categories.uncategorised_documents = [];
    const { component } = createComponent();
    component.categoriesAndDocuments = of(categories);
    component.ngOnInit();

    const first = component.nestedDataSource[0];
    const second = component.nestedDataSource[1];
    const selectedDocument = first.children!.find(node => node.type === DocumentTreeNodeType.DOCUMENT)!;
    component.selectedNodeItem = selectedDocument;
    component.nestedTreeControl.expandDescendants(first);
    component.sortDataSourceAscending(CaseFileViewSortColumns.DOCUMENT_NAME);

    const sortedFirst = component.nestedDataSource.find(node => node.id === first.id)!;
    const sortedSecond = component.nestedDataSource.find(node => node.id === second.id)!;
    const firstCopy = sortedFirst.children!.find(node => node.type === DocumentTreeNodeType.DOCUMENT)!;
    const secondCopy = sortedSecond.children!.find(node => node.type === DocumentTreeNodeType.DOCUMENT)!;
    expect(firstCopy.name).toBe(secondCopy.name);
    expect(firstCopy.id).not.toBe(secondCopy.id);
    expect(component.isSelectedNode(firstCopy)).toBe(true);
    expect(component.isSelectedNode(secondCopy)).toBe(false);
    expect(component.nestedTreeControl.isExpanded(sortedFirst)).toBe(true);
    expect(component.nestedTreeControl.isExpanded(sortedSecond)).toBe(false);
    expect(sortedFirst.children!.find(node => node.name === 'Hearing bundle')!.id)
      .not.toBe(sortedSecond.children!.find(node => node.name === 'Hearing bundle')!.id);
  });

  it('keeps stable document identity when identity fields contain the old delimiter', () => {
    const first = document('same.pdf', '2025-01-01T00:00:00.000Z');
    first.document_binary_url = 'url|part';
    first.attribute_path = 'path';
    const second = document('same.pdf', '2025-01-01T00:00:00.000Z');
    second.document_binary_url = 'url';
    second.attribute_path = 'part|path';
    const { component } = createComponent();

    const firstOrder = component.getDocuments([first, second]);
    const reversedOrder = component.getDocuments([second, first]);

    expect(new Map(firstOrder.map(node => [node.document_binary_url, node.id])))
      .toEqual(new Map(reversedOrder.map(node => [node.document_binary_url, node.id])));
  });

  it('opens allow-listed HTML directly and sends other documents through the media-viewer handoff', () => {
    const { component, windowService, router, documentManagementService } = createComponent();
    const html = new DocumentTreeNode();
    html.document_filename = 'notice.html';
    html.document_binary_url = 'https://documents.example/notice.html';
    html.content_type = 'text/html';
    documentManagementService.isHtmlDocument.mockReturnValue(true);

    component.triggerDocumentAction('openInANewTab', html);

    expect(windowService.openOnNewTab).toHaveBeenCalledWith('https://documents.example/document.html');
    expect(documentManagementService.getMediaViewerInfo).not.toHaveBeenCalled();

    const pdf = new DocumentTreeNode();
    pdf.document_filename = 'evidence.pdf';
    pdf.document_binary_url = 'https://documents.example/evidence.pdf';
    pdf.content_type = 'application/pdf';
    documentManagementService.isHtmlDocument.mockReturnValue(false);

    component.triggerDocumentAction('openInANewTab', pdf);

    const token = router.createUrlTree.mock.calls[0][1].queryParams.mvToken;
    expect(router.createUrlTree).toHaveBeenCalledWith(['/media-viewer'], { queryParams: { mvToken: token } });
    expect(windowService.openOnNewTabWithMessage).toHaveBeenCalledWith(
      `/media-viewer?mvToken=${token}`,
      'media-viewer-payload',
      token
    );
  });

  it('uses the transformed binary URL for download and print, and handles blocked print popups', () => {
    const { component, documentManagementService, windowService } = createComponent();
    documentManagementService.getDocumentBinaryUrl.mockReturnValue('/documentsv2/case-file/binary?token=one');
    const doc = new DocumentTreeNode();
    doc.document_filename = 'evidence.pdf';
    doc.document_binary_url = 'https://documents.example/documents/case-file/binary';
    doc.content_type = 'application/pdf';
    const download = vi.spyOn(component, 'downloadFile').mockImplementation(() => undefined);
    const print = vi.spyOn(component, 'printDocument').mockImplementation(() => undefined);

    component.triggerDocumentAction('download', doc);
    component.triggerDocumentAction('print', doc);

    expect(documentManagementService.getDocumentBinaryUrl).toHaveBeenCalledTimes(2);
    expect(documentManagementService.getDocumentBinaryUrl).toHaveBeenCalledWith({
      document_binary_url: doc.document_binary_url, document_filename: 'evidence.pdf', content_type: 'application/pdf'
    });
    expect(download).toHaveBeenCalledWith('/documentsv2/case-file/binary?token=one', 'evidence.pdf');
    expect(print).toHaveBeenCalledWith('/documentsv2/case-file/binary?token=one');

    print.mockRestore();
    vi.spyOn(window, 'open').mockReturnValueOnce(null);
    component.printDocument('/documentsv2/case-file/binary');
    expect(windowService.alert).toHaveBeenCalledWith('The print window was blocked. Allow pop-ups for this site and try again.');
  });

  it('applies the real document URL transform before downloading', () => {
    const realDocumentManagementService = new DocumentManagementService(
      {} as never,
      {
        getRemoteHrsUrl: () => 'https://hrs.remote.test',
        getHrsUrl: () => '/hrs',
        getRemoteDocumentManagementUrl: () => 'https://dm.remote.test',
        getDocumentManagementUrl: () => '/documents',
        getDocumentManagementUrlV2: () => '/documentsv2',
        getCdamExclusionList: () => ''
      } as never,
      { getItem: () => JSON.stringify({ caseType: 'CIVIL', caseId: 'case-1' }) } as never
    );
    const component = new CaseFileViewFolderComponent(
      { openOnNewTab: vi.fn(), openOnNewTabWithMessage: vi.fn(), alert: vi.fn() } as never,
      {} as never,
      realDocumentManagementService,
      {} as never
    );
    const download = vi.spyOn(component, 'downloadFile').mockImplementation(() => undefined);
    const doc = new DocumentTreeNode();
    doc.document_filename = 'evidence.pdf';
    doc.document_binary_url = 'https://dm.remote.test/documents/id/binary?signature=abc';

    component.triggerDocumentAction('download', doc);

    expect(download).toHaveBeenCalledWith('/documentsv2/documents/id/binary?signature=abc', 'evidence.pdf');
  });

  it('isolates a successful print window and prints only after its document loads', () => {
    const { component } = createComponent();
    const listeners = new Map<string, EventListener>();
    const openedWindow = {
      opener: window,
      addEventListener: vi.fn((event: string, listener: EventListener) => listeners.set(event, listener)),
      print: vi.fn()
    } as unknown as Window;
    vi.spyOn(window, 'open').mockReturnValueOnce(openedWindow);

    component.printDocument('/documentsv2/case-file/binary');

    expect(openedWindow.opener).toBeNull();
    expect(openedWindow.addEventListener).toHaveBeenCalledWith('load', expect.any(Function), { once: true });
    expect(openedWindow.print).not.toHaveBeenCalled();
    listeners.get('load')?.(new Event('load'));
    expect(openedWindow.print).toHaveBeenCalledOnce();
  });

  it('emits a folder move only when the selector returns a category', () => {
    const { component, dialog } = createComponent();
    component.categoriesAndDocuments = of(fixture().data);
    component.ngOnInit();
    const closed = new Subject<string | undefined>();
    dialog.open.mockReturnValue({ afterClosed: () => closed.asObservable() });
    const moved = vi.fn();
    component.moveDocument.subscribe(moved);
    const selectedDocument = component.nestedDataSource[0].children![0];

    component.triggerDocumentAction('changeFolder', selectedDocument);
    expect(dialog.open).toHaveBeenCalledWith(CaseFileViewFolderSelectorComponent, {
      data: { categories: component.categories, document: selectedDocument }
    });
    closed.next(undefined);
    expect(moved).not.toHaveBeenCalled();
    closed.next('new-category');
    expect(moved).toHaveBeenCalledWith({ newCategory: 'new-category', document: selectedDocument });
  });

  it('unsubscribes from category updates and search changes on destroy', () => {
    const { component } = createComponent();
    const categories = new Subject<CategoriesAndDocuments>();
    component.categoriesAndDocuments = categories;
    component.ngOnInit();
    categories.next(fixture().data);
    const currentTree = component.nestedDataSource;

    component.ngOnDestroy();
    categories.next(new CategoriesAndDocuments());
    component.documentSearchFormControl.setValue('needle');

    expect(component.categoriesAndDocumentsSubscription.closed).toBe(true);
    expect(component.documentFilterSubscription.closed).toBe(true);
    expect(component.nestedDataSource).toBe(currentTree);
  });
});

describe('Case-file document action menu keyboard contract', () => {
  it('moves through menu items, closes on Escape and restores focus to its own trigger', async () => {
    const trigger = globalThis.document.createElement('button');
    const menu = globalThis.document.createElement('div');
    const firstItem = globalThis.document.createElement('button');
    const secondItem = globalThis.document.createElement('button');
    firstItem.setAttribute('role', 'menuitem');
    secondItem.setAttribute('role', 'menuitem');
    menu.append(firstItem, secondItem);
    globalThis.document.body.append(trigger, menu);
    const component = new CaseFileViewOverlayMenuComponent();
    Object.assign(component, {
      triggerButton: new ElementRef(trigger),
      menuElement: new ElementRef(menu),
      isOpen: true
    });
    try {
      firstItem.focus();
      component.handleMenuKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      expect(globalThis.document.activeElement).toBe(secondItem);

      component.handleMenuKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(component.isOpen).toBe(false);
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(globalThis.document.activeElement).toBe(trigger);
    } finally {
      trigger.remove();
      menu.remove();
    }
  });
});

describe('Migrated case-file reader lifecycle', () => {
  it('sets move permission and jurisdiction eligibility from session and case context', () => {
    const allowed = createCaseFileReader();
    allowed.component.ngOnInit();
    expect(allowed.component.caseId).toBe('case-1');
    expect(allowed.caseFileViewService.getCategoriesAndDocuments).toHaveBeenCalledExactlyOnceWith('case-1');
    expect(allowed.component.getCategoriesAndDocumentsError).toBe(false);
    expect(allowed.component.allowMoving).toBe(true);
    expect(allowed.component.isIcpEnabled()).toBe(true);

    const denied = createCaseFileReader();
    denied.sessionStorageService.getItem.mockReturnValue('{"roles":["viewer"]}');
    denied.abstractConfig.getIcpJurisdictions.mockReturnValue(['OTHER']);
    denied.component.ngOnInit();
    expect(denied.component.allowMoving).toBe(false);
    expect(denied.component.isIcpEnabled()).toBe(false);
  });

  it('keeps case files read-only when the case field omits ACLs', () => {
    const { component, caseFileViewService } = createCaseFileReader();
    component.caseField.acls = undefined;

    component.ngOnInit();

    expect(caseFileViewService.getCategoriesAndDocuments).toHaveBeenCalledExactlyOnceWith('case-1');
    expect(component.getCategoriesAndDocumentsError).toBe(false);
    expect(component.allowMoving).toBe(false);
  });

  it('defaults to no move permission when user details are malformed', () => {
    const { component, sessionStorageService } = createCaseFileReader();
    sessionStorageService.getItem.mockReturnValue('{invalid-json');

    component.ngOnInit();

    expect(component.allowMoving).toBe(false);
  });

  it('allows ICP when the configured jurisdiction list is empty', () => {
    const { component, abstractConfig } = createCaseFileReader();
    abstractConfig.getIcpJurisdictions.mockReturnValue([]);

    component.ngOnInit();

    expect(component.isIcpEnabled()).toBe(true);
  });

  it('opens HTML directly and routes other documents through Media Viewer', () => {
    const { component, documentManagementService, windowService } = createCaseFileReader();
    const selected = new DocumentTreeNode();
    selected.document_binary_url = '/documents/notice';
    selected.document_filename = 'notice.html';
    selected.content_type = 'text/html';
    documentManagementService.isHtmlDocument.mockReturnValue(true);

    component.setMediaViewerFile(selected);
    expect(windowService.openOnNewTab).toHaveBeenCalledWith('https://documents.example/notice.html');
    expect(component.currentDocument).toBeUndefined();

    documentManagementService.isHtmlDocument.mockReturnValue(false);
    component.setMediaViewerFile(selected);
    expect(documentManagementService.getMediaViewerInfo).toHaveBeenCalledWith({
      document_binary_url: '/documents/notice', document_filename: 'notice.html', content_type: 'text/html'
    });
    expect(component.currentDocument).toEqual({
      document_binary_url: '/documents/notice', document_filename: 'notice.html', content_type: 'text/html'
    });
  });

  it('does not load or create Media Viewer before a document is selected', () => {
    const { loadMediaViewer, mediaViewerHost } = createLazyMediaViewerReader();

    expect(loadMediaViewer).not.toHaveBeenCalled();
    expect(mediaViewerHost.createComponent).not.toHaveBeenCalled();
  });

  it('loads Media Viewer on selection and preserves every viewer input', async () => {
    const { component, loadMediaViewer, getModuleRef, mediaViewerHost, setInput } = createLazyMediaViewerReader();
    const selected = mediaViewerDocument('evidence.pdf');

    component.setMediaViewerFile(selected);
    await vi.waitFor(() => expect(mediaViewerHost.createComponent).toHaveBeenCalledOnce());

    expect(loadMediaViewer).toHaveBeenCalledOnce();
    expect(getModuleRef).toHaveBeenCalledExactlyOnceWith(FakeMediaViewerModule);
    expect(setInput.mock.calls).toEqual([
      ['url', 'https://documents.example/evidence.pdf'],
      ['downloadFileName', 'evidence.pdf'],
      ['showToolbar', true],
      ['contentType', 'application/pdf'],
      ['enableAnnotations', true],
      ['enableRedactions', true],
      ['height', '94.5vh'],
      ['caseId', 'case-123'],
      ['multimediaPlayerEnabled', true],
      ['enableICP', true]
    ]);
  });

  it('shows an import failure and retries on a later document selection', async () => {
    const loadMediaViewer = vi.fn<() => Promise<MediaViewerLoadResult>>()
      .mockRejectedValueOnce(new Error('viewer import failed'))
      .mockResolvedValue({ componentType: FakeMediaViewerComponent, moduleType: FakeMediaViewerModule });
    const { component, getModuleRef, mediaViewerHost, setInput } = createLazyMediaViewerReader(loadMediaViewer);

    component.setMediaViewerFile(mediaViewerDocument('first.pdf'));
    await vi.waitFor(() => expect(component.errorMessages).toEqual([
      'The document viewer could not be loaded. Please try again.'
    ]));

    component.resetErrorMessages();
    component.setMediaViewerFile(mediaViewerDocument('retry.pdf'));
    await vi.waitFor(() => expect(mediaViewerHost.createComponent).toHaveBeenCalledOnce());

    expect(loadMediaViewer).toHaveBeenCalledTimes(2);
    expect(getModuleRef).toHaveBeenCalledOnce();
    expect(setInput).toHaveBeenCalledWith('url', 'https://documents.example/retry.pdf');
  });

  it('ignores a stale viewer import after a newer document selection', async () => {
    const earlier = deferred<MediaViewerLoadResult>();
    const later = deferred<MediaViewerLoadResult>();
    const loadMediaViewer = vi.fn<() => Promise<MediaViewerLoadResult>>().mockReturnValueOnce(earlier.promise).mockReturnValueOnce(later.promise);
    const { component, getModuleRef, mediaViewerHost, setInput } = createLazyMediaViewerReader(loadMediaViewer);

    component.setMediaViewerFile(mediaViewerDocument('earlier.pdf'));
    component.setMediaViewerFile(mediaViewerDocument('later.pdf'));
    later.resolve({ componentType: FakeMediaViewerComponent, moduleType: FakeMediaViewerModule });
    await vi.waitFor(() => expect(mediaViewerHost.createComponent).toHaveBeenCalledOnce());
    earlier.resolve({ componentType: FakeMediaViewerComponent, moduleType: FakeMediaViewerModule });
    await Promise.resolve();

    expect(mediaViewerHost.createComponent).toHaveBeenCalledOnce();
    expect(getModuleRef).toHaveBeenCalledOnce();
    expect(setInput).toHaveBeenCalledWith('url', 'https://documents.example/later.pdf');
    expect(setInput).not.toHaveBeenCalledWith('url', 'https://documents.example/earlier.pdf');
  });

  it('ignores a pending viewer import when the reader is destroyed', async () => {
    const pending = deferred<MediaViewerLoadResult>();
    const loadMediaViewer = vi.fn<() => Promise<MediaViewerLoadResult>>(() => pending.promise);
    const { component, getModuleRef, mediaViewerHost } = createLazyMediaViewerReader(loadMediaViewer);

    component.setMediaViewerFile(mediaViewerDocument('pending.pdf'));
    component.ngOnDestroy();
    pending.resolve({ componentType: FakeMediaViewerComponent, moduleType: FakeMediaViewerModule });
    await Promise.resolve();

    expect(mediaViewerHost.createComponent).not.toHaveBeenCalled();
    expect(getModuleRef).not.toHaveBeenCalled();
  });

  it('keeps HTML documents on the direct new-tab path without loading Media Viewer', () => {
    const { component, loadMediaViewer, mediaViewerHost, documentManagementService, windowService } = createLazyMediaViewerReader();
    documentManagementService.isHtmlDocument.mockReturnValue(true);

    component.setMediaViewerFile(mediaViewerDocument('notice.html', 'text/html'));

    expect(windowService.openOnNewTab).toHaveBeenCalledWith('https://documents.example/notice.html');
    expect(loadMediaViewer).not.toHaveBeenCalled();
    expect(mediaViewerHost.createComponent).not.toHaveBeenCalled();
  });

  it('sends the current case version and unregisters the loading token after a successful move', () => {
    const { component, caseFileViewService, loadingService } = createCaseFileReader();
    component.ngOnInit();
    component.errorMessages = ['previous move failure'];
    const reload = vi.spyOn(component, 'reloadPage').mockImplementation(() => undefined);
    const selected = new DocumentTreeNode();
    selected.attribute_path = 'case.documents[0]';

    component.moveDocument({ document: selected, newCategory: 'evidence' });

    expect(caseFileViewService.updateDocumentCategory).toHaveBeenCalledWith('case-1', 4, 'case.documents[0]', 'evidence');
    expect(loadingService.register).toHaveBeenCalledExactlyOnceWith();
    expect(loadingService.unregister).toHaveBeenCalledWith('loading-token');
    expect(reload).toHaveBeenCalledOnce();
    expect(component.errorMessages).toEqual([]);
  });

  it('does not apply a pending move success or error after the reader is destroyed and finalizes loading', () => {
    const pendingSuccess = new Subject<boolean>();
    const successfulReader = createCaseFileReader(undefined, pendingSuccess);
    successfulReader.component.ngOnInit();
    successfulReader.component.errorMessages = ['existing message'];
    const successfulReload = vi.spyOn(successfulReader.component, 'reloadPage').mockImplementation(() => undefined);

    successfulReader.component.moveDocument({ document: new DocumentTreeNode(), newCategory: 'evidence' });
    successfulReader.component.ngOnDestroy();
    pendingSuccess.next(true);
    pendingSuccess.complete();

    expect(successfulReload).not.toHaveBeenCalled();
    expect(successfulReader.component.errorMessages).toEqual(['existing message']);
    expect(successfulReader.loadingService.unregister).toHaveBeenCalledExactlyOnceWith('loading-token');

    const pendingError = new Subject<boolean>();
    const failedReader = createCaseFileReader(undefined, pendingError);
    failedReader.component.ngOnInit();
    failedReader.component.errorMessages = ['existing message'];
    failedReader.component.moveDocument({ document: new DocumentTreeNode(), newCategory: 'evidence' });
    failedReader.component.ngOnDestroy();
    pendingError.error(new Error('late move failure'));

    expect(failedReader.component.errorMessages).toEqual(['existing message']);
    expect(failedReader.changeDetectorRef.markForCheck).not.toHaveBeenCalled();
    expect(failedReader.loadingService.unregister).toHaveBeenCalledExactlyOnceWith('loading-token');
  });

  it('reports the case-file service error without leaving a stale success state', () => {
    const { component } = createCaseFileReader(undefined, of(true), throwError(() => new Error('categories unavailable')));

    component.ngOnInit();

    expect(component.getCategoriesAndDocumentsError).toBe(true);
  });

  it('renders an empty case-file tree when the service returns no categories or documents', () => {
    const { component } = createComponent();
    const data = new CategoriesAndDocuments();
    data.categories = [];
    data.uncategorised_documents = [];
    component.categoriesAndDocuments = of(data);

    component.ngOnInit();

    expect(component.nestedDataSource).toEqual([]);
    expect(component.documentCount).toBe(0);
  });

  it.each([
    [HttpStatusCode.BadRequest, 'The request was invalid. Check the document path and destination folder.'],
    [HttpStatusCode.Conflict, 'This case changed since you opened it. Refresh and try again.'],
    [HttpStatusCode.NotFound, 'The document or destination folder could not be found.'],
    [HttpStatusCode.Forbidden, 'You do not have permission to move this document to the selected folder.'],
    [HttpStatusCode.Unauthorized, 'You do not have permission to move this document to the selected folder.'],
    [HttpStatusCode.ServiceUnavailable, 'The service is temporarily unavailable. Please try again in a moment.'],
    [HttpStatusCode.GatewayTimeout, 'The service is temporarily unavailable. Please try again in a moment.'],
    [HttpStatusCode.InternalServerError, 'We couldn\'t move the document. Please try again.'],
    [418, 'We couldn\'t move the document. Please try again.']
  ])('reports an actionable message and releases loading state for move status %s', (status, message) => {
    const { component, loadingService, changeDetectorRef } = createCaseFileReader(undefined, throwError(() => new HttpErrorResponse({ status })));
    component.ngOnInit();
    component.moveDocument({ document: new DocumentTreeNode(), newCategory: 'evidence' });
    expect(component.errorMessages).toEqual([message]);
    expect(changeDetectorRef.markForCheck).toHaveBeenCalledExactlyOnceWith();
    expect(loadingService.unregister).toHaveBeenCalledWith('loading-token');
  });

  it('reports a generic move error and releases loading state for an untyped failure', () => {
    const { component, loadingService, changeDetectorRef } = createCaseFileReader(undefined, throwError(() => new Error('move failed')));
    component.ngOnInit();

    component.moveDocument({ document: new DocumentTreeNode(), newCategory: 'evidence' });

    expect(component.errorMessages).toEqual(['We couldn\'t move the document. Please try again.']);
    expect(changeDetectorRef.markForCheck).toHaveBeenCalledExactlyOnceWith();
    expect(loadingService.unregister).toHaveBeenCalledWith('loading-token');
  });

  it('releases document drag listeners when the component is destroyed', () => {
    const domDocument = globalThis.document;
    const host = domDocument.createElement('div');
    const parent = domDocument.createElement('div');
    const slider = domDocument.createElement('div');
    const documentTree = domDocument.createElement('div');
    slider.className = 'slider';
    documentTree.className = 'document-tree-container';
    parent.append(slider, documentTree);
    host.append(parent);
    domDocument.body.append(host);
    vi.spyOn(parent, 'getBoundingClientRect').mockReturnValue({ width: 200 } as DOMRect);
    vi.spyOn(documentTree, 'getBoundingClientRect').mockReturnValue({ width: 100 } as DOMRect);

    const { component } = createCaseFileReader(host);

    try {
      component.ngAfterViewInit();
      slider.dispatchEvent(new MouseEvent('mousedown', { clientX: 10, bubbles: true }));
      const activeMove = new MouseEvent('mousemove', { clientX: 30, bubbles: true, cancelable: true });
      domDocument.dispatchEvent(activeMove);
      expect(activeMove.defaultPrevented).toBe(true);
      expect(documentTree.style.width).toBe('60%');

      component.ngOnDestroy();
      slider.dispatchEvent(new MouseEvent('mousedown', { clientX: 10, bubbles: true }));
      const moveAfterDestroy = new MouseEvent('mousemove', { clientX: 50, bubbles: true, cancelable: true });
      domDocument.dispatchEvent(moveAfterDestroy);

      expect(moveAfterDestroy.defaultPrevented).toBe(false);
      expect(documentTree.style.width).toBe('60%');
    } finally {
      component.ngOnDestroy();
      host.remove();
    }
  });
});
