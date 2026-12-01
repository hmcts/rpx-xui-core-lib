import { describe, expect, it, vi } from 'vitest';
import { Subject, of } from 'rxjs';
import {
  CaseFileViewFolderComponent,
  CaseFileViewFolderSelectorComponent
} from '@hmcts/rpx-xui-core-lib/case/file-view-read';
import {
  CategoriesAndDocuments,
  CaseFileViewCategory,
  CaseFileViewDocument,
  CaseFileViewSortColumns,
  DocumentManagementService,
  DocumentTreeNode,
  DocumentTreeNodeType,
  WindowService
} from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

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
    openOnNewTabWithMessage: vi.fn()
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

describe('Migrated case-file folder', () => {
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
