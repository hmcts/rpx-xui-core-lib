import { NestedTreeControl } from '@angular/cdk/tree';
import { ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { Observable, Subscription, of } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';
import {
  CaseFileViewCategory,
  CaseFileViewDocument,
  CaseFileViewSortColumns,
  CategoriesAndDocuments,
  DocumentTreeNode,
  DocumentTreeNodeType,
  DocumentManagementService
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { WindowService } from '@hmcts/rpx-xui-core-lib/browser/window';
import { SortOrder } from '@hmcts/rpx-xui-core-lib/case/models';
import { FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFileViewFolderSelectorComponent } from '../case-file-view-folder-selector/case-file-view-folder-selector.component';
@Component({
  selector: 'ccd-case-file-view-folder',
  templateUrl: './case-file-view-folder.component.html',
  styleUrls: ['./case-file-view-folder.component.scss'],
  standalone: false
})
export class CaseFileViewFolderComponent implements OnInit, OnDestroy {
  private static readonly UNCATEGORISED_DOCUMENTS_TITLE = 'Uncategorised documents';
  private static readonly DOCUMENT_SEARCH_FORM_CONTROL_NAME = 'documentSearchFormControl';
  private static readonly MINIMUM_SEARCH_CHARACTERS = 1;

  @Input() public categoriesAndDocuments: Observable<CategoriesAndDocuments>;
  @Input() public allowMoving: boolean;
  @Output() public clickedDocument = new EventEmitter<DocumentTreeNode>();
  @Output() public moveDocument = new EventEmitter<{ newCategory: string, document: DocumentTreeNode }>();

  public nestedTreeControl: NestedTreeControl<DocumentTreeNode>;
  public nestedDataSource: DocumentTreeNode[];
  public categories: CaseFileViewCategory[] = [];
  public categoriesAndDocumentsSubscription: Subscription;
  public selectedNodeItem: DocumentTreeNode | undefined;

  public documentFilterFormGroup: FormGroup;
  public documentSearchFormControl: FormControl;
  public documentTreeData: DocumentTreeNode[];
  public documentFilterSubscription: Subscription;
  public searchTermLength: number;

  private getChildren = (node: DocumentTreeNode) => of(node.children);
  public nestedChildren = (_: number, nodeData: DocumentTreeNode) => nodeData.children;
  public hasNestedChildren = (index: number, nodeData: DocumentTreeNode): boolean => !!this.nestedChildren(index, nodeData);
  public isSelectedNode(node: DocumentTreeNode): boolean {
    return this.selectedNodeItem === node || (!!this.selectedNodeItem?.id && this.selectedNodeItem.id === node.id);
  }
  public get documentCount() {
    if (this.nestedDataSource?.length) {
      return this.nestedDataSource.reduce((acc, item) => {
        return acc + item.childDocumentCount;
      }, 0);
    } else {
      return 0;
    }
  }

  constructor(
    private readonly windowService: WindowService,
    private readonly router: Router,
    private readonly documentManagementService: DocumentManagementService,
    private readonly dialog: MatDialog,
    private readonly changeDetector?: ChangeDetectorRef
  ) {
    this.nestedTreeControl = new NestedTreeControl<DocumentTreeNode>(this.getChildren);
  }

  // Retain the Toolkit event-handler signature.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public collapseAll(_expand: boolean) {
    this.nestedTreeControl.collapseAll();
  }

  // Retain the Toolkit event-handler signature.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public expandAll(_expand: boolean) {
    this.nestedDataSource.forEach((node) => {
      this.nestedTreeControl.expandDescendants(node);
    });
  }

  public ngOnInit(): void {
    this.documentFilterFormGroup = new FormGroup({});
    this.documentSearchFormControl = new FormControl('');
    this.documentFilterFormGroup.addControl(CaseFileViewFolderComponent.DOCUMENT_SEARCH_FORM_CONTROL_NAME, this.documentSearchFormControl);

    // Listen to search input and initiate filter documents if at least three characters entered
    this.documentFilterSubscription = this.documentSearchFormControl.valueChanges.pipe(
      tap((searchTerm: string) => this.searchTermLength = searchTerm.length),
      switchMap((searchTerm: string) => this.filter(searchTerm.toLowerCase()).pipe())
    ).subscribe(documentTreeData => {
      this.nestedDataSource = documentTreeData;
      this.nestedTreeControl.dataNodes = documentTreeData;
      if (this.searchTermLength >= CaseFileViewFolderComponent.MINIMUM_SEARCH_CHARACTERS) {
        this.nestedTreeControl.expandAll();
      } else {
        this.nestedTreeControl.collapseAll();
      }
    });

    // Subscribe to the input categories and documents, and generate tree data and initialise cdk tree
    this.categoriesAndDocumentsSubscription = this.categoriesAndDocuments.subscribe(categoriesAndDocuments => {
      const categories = categoriesAndDocuments.categories;
      this.categories = categories;
      // Generate document tree data from categories
      this.documentTreeData = this.generateTreeData(categories);
      // Append uncategorised documents
      if (categoriesAndDocuments.uncategorised_documents && categoriesAndDocuments.uncategorised_documents.length > 0) {
        const uncategorisedDocuments = this.getUncategorisedDocuments(categoriesAndDocuments.uncategorised_documents);
        this.documentTreeData.push(uncategorisedDocuments);
      }

      // Initialise cdk tree with generated data
      this.nestedDataSource = this.documentTreeData;
      this.nestedTreeControl.dataNodes = this.documentTreeData;
      this.sortDataSourceDescending(CaseFileViewSortColumns.DOCUMENT_UPLOAD_TIMESTAMP);
      this.changeDetector?.markForCheck();
    });
  }

  public generateTreeData(categories: CaseFileViewCategory[], parentIdentity: string[] = []): DocumentTreeNode[] {
    return categories.reduce((tree, node, index) => {
      const identity = [...parentIdentity, node.category_id || `${node.category_name}:${index}`];
      const newDocumentTreeNode = new DocumentTreeNode();
      newDocumentTreeNode.id = `folder:${identity.map(encodeURIComponent).join('/')}`;
      newDocumentTreeNode.name = node.category_name;
      newDocumentTreeNode.type = DocumentTreeNodeType.FOLDER;
      newDocumentTreeNode.children = [
        ...this.generateTreeData(node.sub_categories, identity),
        ...this.getDocuments(node.documents, identity)
      ];
      newDocumentTreeNode.category_order = node.category_order;

      return [
        ...tree,
        newDocumentTreeNode,
      ].sort((a,b) => a.category_order - b.category_order);
    }, []);
  }

  public getDocuments(documents: CaseFileViewDocument[], parentIdentity: string[] = []): DocumentTreeNode[] {
    const documentsToReturn: DocumentTreeNode[] = [];
    const duplicateCounts = new Map<string, number>();
    documents.forEach(document => {
      const documentTreeNode = new DocumentTreeNode();
      const identity = JSON.stringify([document.document_binary_url ?? '', document.attribute_path ?? '',
        document.document_filename ?? '', document.upload_timestamp?.toString() ?? '']);
      const duplicateIndex = duplicateCounts.get(identity) ?? 0;
      duplicateCounts.set(identity, duplicateIndex + 1);
      documentTreeNode.id = `document:${[...parentIdentity, identity, String(duplicateIndex)].map(encodeURIComponent).join('/')}`;
      documentTreeNode.name = document.document_filename;
      documentTreeNode.type = DocumentTreeNodeType.DOCUMENT;
      documentTreeNode.document_filename = document.document_filename;
      documentTreeNode.document_binary_url = document.document_binary_url;
      if (document.content_type) {
        documentTreeNode.content_type = document.content_type;
      }
      documentTreeNode.attribute_path = document.attribute_path;
      documentTreeNode.upload_timestamp = document.upload_timestamp ? document.upload_timestamp.toString() : '';

      documentsToReturn.push(documentTreeNode);
    });

    return documentsToReturn;
  }

  public getUncategorisedDocuments(uncategorisedDocuments: CaseFileViewDocument[]): DocumentTreeNode {
    const documents: DocumentTreeNode[] = [];
    const duplicateCounts = new Map<string, number>();
    uncategorisedDocuments.forEach(document => {
      const documentTreeNode = new DocumentTreeNode();
      const identity = JSON.stringify([document.document_binary_url ?? '', document.attribute_path ?? '',
        document.document_filename ?? '', document.upload_timestamp?.toString() ?? '']);
      const duplicateIndex = duplicateCounts.get(identity) ?? 0;
      duplicateCounts.set(identity, duplicateIndex + 1);
      documentTreeNode.id = `document:uncategorised/${[identity, String(duplicateIndex)].map(encodeURIComponent).join('/')}`;
      documentTreeNode.name = document.document_filename;
      documentTreeNode.type = DocumentTreeNodeType.DOCUMENT;
      documentTreeNode.document_filename = document.document_filename;
      documentTreeNode.document_binary_url = document.document_binary_url;
      if (document.content_type) {
        documentTreeNode.content_type = document.content_type;
      }
      documentTreeNode.attribute_path = document.attribute_path;
      documentTreeNode.upload_timestamp = document.upload_timestamp ? document.upload_timestamp.toString() : '';

      documents.push(documentTreeNode);
    });

    const uncategorisedNode = new DocumentTreeNode();
    uncategorisedNode.id = 'folder:uncategorised';
    uncategorisedNode.name = CaseFileViewFolderComponent.UNCATEGORISED_DOCUMENTS_TITLE;
    uncategorisedNode.type = DocumentTreeNodeType.FOLDER;
    uncategorisedNode.children = documents;

    return uncategorisedNode;
  }

  public filter(searchTerm: string): Observable<DocumentTreeNode[]> {
    // Make a copy of the data so we do not mutate the original
    function copy(node: DocumentTreeNode) {
      const documentTreeNode = new DocumentTreeNode();
      return Object.assign(documentTreeNode, node);
    }

    let filteredData = this.documentTreeData;
    if (searchTerm && searchTerm.length >= CaseFileViewFolderComponent.MINIMUM_SEARCH_CHARACTERS && this.documentFilterFormGroup.controls[CaseFileViewFolderComponent.DOCUMENT_SEARCH_FORM_CONTROL_NAME].value.length > 0) {
      filteredData = this.documentTreeData.map(copy).filter(function filterTreeData(node: DocumentTreeNode) {
        if (node.name && node.name.toLowerCase().includes(searchTerm) && node.type === DocumentTreeNodeType.DOCUMENT) {
          return true;
        }
        // Call recursively if node has children
        if (node.children) {
          return (node.children = node.children.map(copy).filter(filterTreeData)).length;
        }
      });
    }
    return of(filteredData);
  }

  public triggerDocumentAction(
    actionType: 'changeFolder' | 'openInANewTab' | 'download' | 'print',
    documentTreeNode: DocumentTreeNode
  ): void {
    switch (actionType) {
      case ('changeFolder'):
        this.openMoveDialog(documentTreeNode);
        break;
      case ('openInANewTab'):
        const documentDetails = {
          document_binary_url: documentTreeNode.document_binary_url,
          document_filename: documentTreeNode.document_filename,
          content_type: documentTreeNode.content_type
        };
        const isHtmlDocument = this.documentManagementService.isHtmlDocument(documentDetails);
        if (isHtmlDocument) {
          const documentBinaryUrl = this.documentManagementService.getDocumentBinaryUrl(documentDetails);
          if (documentBinaryUrl) {
            this.windowService.openOnNewTab(documentBinaryUrl);
            return;
          }
        }

        const token = FieldsUtils.createToken();
        const payload = this.documentManagementService.getMediaViewerInfo({
          document_binary_url: documentTreeNode.document_binary_url,
          document_filename: documentTreeNode.document_filename,
          content_type: documentTreeNode.content_type
        });
        const mediaViewerUrl = this.router.createUrlTree(
          ['/media-viewer'],
          { queryParams: { mvToken: token } }
        )?.toString();

        if (mediaViewerUrl) {
          this.windowService.openOnNewTabWithMessage(mediaViewerUrl, payload, token);
        }
        break;
      case ('download'):
        const downloadUrl = this.getDocumentActionUrl(documentTreeNode);
        if (downloadUrl) {
          this.downloadFile(downloadUrl, documentTreeNode.document_filename);
        }
        break;
      case ('print'):
        const printUrl = this.getDocumentActionUrl(documentTreeNode);
        if (printUrl) {
          this.printDocument(printUrl);
        }
        break;
      default:
        return;
    }
  }

  public sortDataSourceAscending(column: number) {
    const sortedData = this.nestedDataSource.map(item => {
      item.sortChildrenAscending(column, SortOrder.ASCENDING);
      return item;
    });

    this.updateNodeData(sortedData);
  }

  public sortDataSourceDescending(column: number) {
    const sortedData = this.nestedDataSource.map(item => {
      item.sortChildrenDescending(column, SortOrder.DESCENDING);
      return item;
    });

    this.updateNodeData(sortedData);
  }

  public updateNodeData(data: DocumentTreeNode[]): void {
    const prevSelected = this.nestedTreeControl.expansionModel.selected.map(
      (item) => {
        return item.id;
      });

    this.nestedTreeControl.collapseAll();
    this.nestedDataSource = data.map((item) => {
      const newDocumentTreeNode = new DocumentTreeNode();
      newDocumentTreeNode.id = item.id;
      newDocumentTreeNode.name = item.name;
      newDocumentTreeNode.type = item.type;
      newDocumentTreeNode.children = item.children;

      return newDocumentTreeNode;
    });

    const flattenedArray = this.nestedDataSource.map((item) => {
      return item.flattenedAll;
    }).flat();
    const newObjects = flattenedArray.filter((item) => {
      return item.id && prevSelected.includes(item.id);
    });
    newObjects.forEach(object => this.nestedTreeControl.expand(object));
  }

  public ngOnDestroy(): void {
    this.categoriesAndDocumentsSubscription?.unsubscribe();
    this.documentFilterSubscription?.unsubscribe();
  }

  private openMoveDialog(node: DocumentTreeNode): void {
    const dialogRef = this.dialog.open(CaseFileViewFolderSelectorComponent, {
      data: { categories: this.categories, document: node }
    });
    dialogRef.componentRef?.changeDetectorRef.detectChanges();

    dialogRef.afterClosed().subscribe(newCatId => {
      if (newCatId) {
        this.moveDocument.emit({ newCategory: newCatId, document: node });
      }
    });
  }

  public printDocument(url: string): void {
    const printWindow = window.open(url);
    if (!printWindow) {
      this.windowService.alert('The print window was blocked. Allow pop-ups for this site and try again.');
      return;
    }
    printWindow.opener = null;
    printWindow.addEventListener('load', () => printWindow.print(), { once: true });
  }

  public downloadFile(url: string, downloadFileName: string): void {
    const a = document.createElement('a');
    document.body.appendChild(a);
    a.setAttribute('style', 'display: none');
    a.href = url;
    a.download = downloadFileName;
    a.click();
    a.remove();
  }

  private getDocumentActionUrl(documentTreeNode: DocumentTreeNode): string | undefined {
    const transformedUrl = this.documentManagementService.getDocumentBinaryUrl({
      document_binary_url: documentTreeNode.document_binary_url,
      document_filename: documentTreeNode.document_filename,
      content_type: documentTreeNode.content_type
    });
    if (!transformedUrl) {
      return undefined;
    }
    try {
      const resolvedUrl = new URL(transformedUrl, window.location.origin);
      return `${resolvedUrl.pathname}${resolvedUrl.search}`;
    } catch {
      return undefined;
    }
  }
}
