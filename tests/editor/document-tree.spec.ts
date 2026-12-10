import { describe, expect, it, vi } from 'vitest';
import { DocumentManagementService as CoreDocumentManagementService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DocumentManagementService } from '../../projects/core-lib/case/editor-source/lib/shared/services/document-management/document-management.service';
import { DocumentTreeNode } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-file-view/document-tree-node/document-tree-node.model';
import { DocumentTreeNodeType } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-file-view/document-tree-node/document-tree-node-type.model';
import { CaseFileViewSortColumns } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-file-view/case-file-view-sort-columns.enum';
import { SortOrder } from '../../projects/core-lib/case/editor-source/lib/shared/domain/sort-order.enum';

export const registered = true;

describe('Document tree migration contract', () => {
  it('flattens a leaf and nested folders even when children are absent', () => {
    const leaf = Object.assign(new DocumentTreeNode(), { name: 'Leaf' });
    const folder = Object.assign(new DocumentTreeNode(), { name: 'Folder', children: [leaf] });
    const root = Object.assign(new DocumentTreeNode(), { name: 'Root', children: [folder] });
    expect(leaf.flattenedAll).toEqual([leaf]);
    expect(root.flattenedAll).toEqual([root, folder, leaf]);
  });
  it('sorts document children recursively and retains document counts', () => {
    const root = new DocumentTreeNode();
    const folder = new DocumentTreeNode();
    folder.type = DocumentTreeNodeType.FOLDER;
    const a = Object.assign(new DocumentTreeNode(), { name: 'A', type: DocumentTreeNodeType.DOCUMENT });
    const b = Object.assign(new DocumentTreeNode(), { name: 'B', type: DocumentTreeNodeType.DOCUMENT });
    folder.children = [b, a];
    root.children = [folder];
    expect(root.childDocumentCount).toBe(2);
    root.sortChildrenAscending(CaseFileViewSortColumns.DOCUMENT_NAME, SortOrder.ASCENDING);
    expect(folder.children.map(item => item.name)).toEqual(['A', 'B']);
    root.sortChildrenDescending(CaseFileViewSortColumns.DOCUMENT_NAME, SortOrder.DESCENDING);
    expect(folder.children.map(item => item.name)).toEqual(['B', 'A']);
    expect(root.childDocumentCount).toBe(2);
  });

  it('sorts upload timestamps recursively in both directions and keeps missing dates last', () => {
    const document = (name: string, upload_timestamp: string) => Object.assign(new DocumentTreeNode(), {
      name, type: DocumentTreeNodeType.DOCUMENT, upload_timestamp
    });
    const folder = Object.assign(new DocumentTreeNode(), {
      name: 'Folder', type: DocumentTreeNodeType.FOLDER,
      children: [document('nested-recent.pdf', '2025-03-01T00:00:00.000Z'), document('nested-missing.pdf', ''), document('nested-old.pdf', '2025-01-01T00:00:00.000Z')]
    });
    const root = Object.assign(new DocumentTreeNode(), {
      name: 'Root', type: DocumentTreeNodeType.FOLDER,
      children: [folder, document('recent.pdf', '2025-03-01T00:00:00.000Z'), document('missing.pdf', ''), document('old.pdf', '2025-01-01T00:00:00.000Z')]
    });

    root.sortChildrenAscending(CaseFileViewSortColumns.DOCUMENT_UPLOAD_TIMESTAMP, SortOrder.ASCENDING);
    expect(root.children!.map(node => node.name)).toEqual(['Folder', 'old.pdf', 'recent.pdf', 'missing.pdf']);
    expect(folder.children!.map(node => node.name)).toEqual(['nested-old.pdf', 'nested-recent.pdf', 'nested-missing.pdf']);

    root.sortChildrenDescending(CaseFileViewSortColumns.DOCUMENT_UPLOAD_TIMESTAMP, SortOrder.DESCENDING);
    expect(root.children!.map(node => node.name)).toEqual(['Folder', 'recent.pdf', 'old.pdf', 'missing.pdf']);
    expect(folder.children!.map(node => node.name)).toEqual(['nested-recent.pdf', 'nested-old.pdf', 'nested-missing.pdf']);
  });

  it('sorts Toolkit-formatted upload dates recursively in both directions and retains folder positions', () => {
    const document = (name: string, upload_timestamp: string) => Object.assign(new DocumentTreeNode(), {
      name, type: DocumentTreeNodeType.DOCUMENT, upload_timestamp
    });
    const categoryB = Object.assign(new DocumentTreeNode(), {
      name: 'Category B', type: DocumentTreeNodeType.FOLDER,
      children: [document('Document E', '11 Jun 2023'), document('Document G', ''), document('Document F', '12 Mar 2023')]
    });
    const categoryD = Object.assign(new DocumentTreeNode(), {
      name: 'Category D', type: DocumentTreeNodeType.FOLDER,
      children: [document('Document J', '18 Dec 2022'), document('Document I', '28 Jul 2022'), document('Document H', ''), document('Document K', '23 Aug 2022')]
    });
    const categoryC = Object.assign(new DocumentTreeNode(), { name: 'Category C', type: DocumentTreeNodeType.FOLDER });
    const root = Object.assign(new DocumentTreeNode(), {
      name: 'Category A', type: DocumentTreeNodeType.FOLDER,
      children: [categoryB, categoryD, categoryC, document('Document C', ''), document('Document B', '12 Jan 2023'), document('Document A', '17 Feb 2023'), document('Document D', '16 Jan 2023')]
    });

    root.sortChildrenAscending(CaseFileViewSortColumns.DOCUMENT_UPLOAD_TIMESTAMP, SortOrder.ASCENDING);
    expect(root.children!.map(node => node.name)).toEqual(['Category B', 'Category D', 'Category C', 'Document B', 'Document D', 'Document A', 'Document C']);
    expect(categoryB.children!.map(node => node.name)).toEqual(['Document F', 'Document E', 'Document G']);
    expect(categoryD.children!.map(node => node.name)).toEqual(['Document I', 'Document K', 'Document J', 'Document H']);

    root.sortChildrenDescending(CaseFileViewSortColumns.DOCUMENT_UPLOAD_TIMESTAMP, SortOrder.DESCENDING);
    expect(root.children!.map(node => node.name)).toEqual(['Category B', 'Category D', 'Category C', 'Document A', 'Document D', 'Document B', 'Document C']);
    expect(categoryB.children!.map(node => node.name)).toEqual(['Document E', 'Document F', 'Document G']);
    expect(categoryD.children!.map(node => node.name)).toEqual(['Document J', 'Document K', 'Document I', 'Document H']);
  });
});

describe('Document type migration contract', () => {
  it('recognises HTML only by the allowed MIME type or missing-MIME extension fallback', () => {
    const service = Object.create(DocumentManagementService.prototype) as DocumentManagementService;
    expect(service.isHtmlDocument({ content_type: ' Text/HTML; charset=utf-8', document_filename: 'file.pdf' })).toBe(true);
    expect(service.isHtmlDocument({ document_filename: 'file.HTML' })).toBe(true);
    expect(service.isHtmlDocument({ content_type: 'application/pdf', document_filename: 'file.html' })).toBe(false);
    expect(service.isHtmlDocument({ content_type: 'application/xhtml+xml', document_filename: 'file.html' })).toBe(false);
    expect(service.isHtmlDocument({ document_filename: 'file.pdf' })).toBe(false);
  });
});

describe('Document management service migration contract', () => {
  function service(config: object = {}) {
    const instance = Object.assign(Object.create(CoreDocumentManagementService.prototype), { appConfig: config }) as CoreDocumentManagementService;
    vi.spyOn(instance, 'setCaseInfo').mockImplementation(() => undefined);
    return instance;
  }

  it('maps known file extensions to Media Viewer types and preserves unknown extensions', () => {
    const instance = service();
    expect(['notice.PNG', 'notice.docx', 'notice.xlsx', 'notice.ppt', 'notice.txt', 'notice.rtf', 'notice.pdf', 'notice.csv']
      .map(document_filename => instance.getContentType({ document_filename }))).toEqual([
      'image', 'word', 'excel', 'powerpoint', 'txt', 'rtf', 'pdf', 'csv'
    ]);
    expect(instance.getContentType({})).toBe('<unknown>');
    expect(instance.getContentType({ document_filename: 'empty.' })).toBe('');
  });

  it('preserves the complete Media Viewer payload for Toolkit document-name categories', () => {
    const instance = service({
      getAnnotationApiUrl: () => '/em-anno',
      getRemoteHrsUrl: () => '',
      getHrsUrl: () => '/hearing-recordings',
      getRemoteDocumentManagementUrl: () => '',
      getDocumentManagementUrl: () => '/documents',
      getDocumentManagementUrlV2: () => '/documentsv2',
      getCdamExclusionList: () => ''
    });
    const documents = [
      ['sample.pdf', 'pdf'], ['sample.jpeg', 'image'], ['sample.gif', 'image'], ['sample.png', 'image'],
      ['sample.doc', 'word'], ['sample.docx', 'word'], ['sample.xls', 'excel'], ['sample.xlsx', 'excel'],
      ['sample.txt', 'txt'], ['sample.rtf', 'rtf'], ['sample.', ''], ['sample', '<unknown>'],
      ['sample.tif', 'tif'], ['sample.TiF', 'TiF'], ['sample.TFF', 'TFF'], ['sample.tiff', 'tiff'],
      ['sample.TiFf', 'TiFf'], ['sample.TIFF', 'TIFF']
    ];

    expect(documents.map(([document_filename]) => JSON.parse(instance.getMediaViewerInfo({
      document_binary_url: '/documents/document-123/binary', document_filename,
      id: 'document-123', jurisdiction: 'PUBLIC'
    })))).toEqual(documents.map(([document_filename, content_type]) => ({
      document_binary_url: '/documents/document-123/binary', document_filename, content_type,
      annotation_api_url: '/em-anno', case_id: 'document-123', case_jurisdiction: 'PUBLIC'
    })));
  });

  it('rewrites remote binary origins to the configured secure or legacy document store', () => {
    const config = {
      getRemoteHrsUrl: () => 'remote-hrs', getHrsUrl: () => 'hrs',
      getRemoteDocumentManagementUrl: () => 'remote-doc',
      getDocumentManagementUrlV2: () => 'secure-doc', getDocumentManagementUrl: () => 'legacy-doc'
    };
    const instance = service(config);
    const secureMode = vi.spyOn(instance, 'isDocumentSecureModeEnabled').mockReturnValue(true);

    expect(instance.getDocumentBinaryUrl({ document_binary_url: 'remote-hrs/remote-doc/file' })).toBe('hrs/secure-doc/file');
    expect(instance.getDocumentBinaryUrl({})).toBe('');
    secureMode.mockReturnValue(false);
    expect(instance.getDocumentBinaryUrl({ document_binary_url: 'remote-doc/file' })).toBe('legacy-doc/file');
  });

  it('parses session case data safely and disables secure storage only for configured exclusions', () => {
    const logMessage = vi.fn();
    const instance = service({ getCdamExclusionList: () => 'LEGACY' , logMessage } as unknown as AbstractAppConfig);
    Object.assign(instance, { caseTypeId: 'LEGACY' });

    expect(instance.parseCaseInfo(null)).toBeNull();
    expect(instance.parseCaseInfo('{bad json')).toBeNull();
    expect(instance.parseCaseInfo('{"caseType":"LEGACY"}')).toEqual({ caseType: 'LEGACY' });
    expect(logMessage).toHaveBeenCalledWith('Failed to parse caseInfo from session storage');
    expect(instance.isDocumentSecureModeEnabled()).toBe(false);
    (instance as unknown as { appConfig: AbstractAppConfig }).appConfig = { getCdamExclusionList: () => '' } as AbstractAppConfig;
    expect(instance.isDocumentSecureModeEnabled()).toBe(true);
  });
});
