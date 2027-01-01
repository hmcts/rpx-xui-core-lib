import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ComponentRef,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  ViewContainerRef
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { EMPTY, fromEvent, Observable, of, Subject, Subscription } from 'rxjs';
import { catchError, finalize, map, shareReplay, switchMap, takeUntil } from 'rxjs/operators';
import {
  CaseField,
  UserInfo,
  LoadingService,
  SessionStorageService,
  AbstractAppConfig,
  CaseNotifier,
  safeJsonParse
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CaseFileViewDocument,
  CategoriesAndDocuments,
  DocumentTreeNode,
  CaseFileViewService,
  DocumentManagementService
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { WindowService } from '@hmcts/rpx-xui-core-lib/browser/window';
import { MediaViewerModuleService } from './media-viewer-module.service';

@Component({
  selector: 'ccd-case-file-view-field',
  templateUrl: './case-file-view-field.component.html',
  styleUrls: ['./case-file-view-field.component.scss'],
  standalone: false
})
export class CaseFileViewFieldComponent implements OnInit, AfterViewInit, OnDestroy {
  public static readonly PARAM_CASE_ID = 'cid';
  public allowMoving = true;
  public categoriesAndDocuments$: Observable<CategoriesAndDocuments>;
  protected folderCategoriesAndDocuments$: Observable<CategoriesAndDocuments>;
  public categoriesAndDocumentsSubscription: Subscription;
  public getCategoriesAndDocumentsError = false;
  public currentDocument: CaseFileViewDocument | undefined;
  public errorMessages = [] as string[];
  private caseVersion: number;
  private readonly destroy$ = new Subject<void>();
  public caseField: CaseField;
  public icp_jurisdictions: string[] = [];
  public icpEnabled: boolean = false;
  public caseId: string;
  @ViewChild('mediaViewerHost', { read: ViewContainerRef })
  private mediaViewerHost: ViewContainerRef;
  private mediaViewerComponentRef: ComponentRef<unknown>;
  private mediaViewerRenderId = 0;

  constructor(private readonly elementRef: ElementRef,
    private readonly route: ActivatedRoute,
    private caseFileViewService: CaseFileViewService,
    private documentManagementService: DocumentManagementService,
    private readonly loadingService: LoadingService,
    private readonly sessionStorageService: SessionStorageService,
    private readonly windowService: WindowService,
    private readonly caseNotifier: CaseNotifier,
    private readonly abstractConfig: AbstractAppConfig,
    private readonly changeDetectorRef: ChangeDetectorRef,
    private readonly mediaViewerModuleService: MediaViewerModuleService,
  ) { }

  public ngOnInit(): void {
    this.caseId = this.route.snapshot.paramMap.get(CaseFileViewFieldComponent.PARAM_CASE_ID);
    this.categoriesAndDocuments$ = this.caseFileViewService.getCategoriesAndDocuments(this.caseId).pipe(
      shareReplay({ bufferSize: 1, refCount: true })
    );
    this.folderCategoriesAndDocuments$ = this.categoriesAndDocuments$.pipe(catchError(() => EMPTY));
    this.categoriesAndDocumentsSubscription = this.categoriesAndDocuments$.subscribe({
      next: data => {
        this.caseVersion = data.case_version;
      },
      error: () => {
        this.getCategoriesAndDocumentsError = true;
        this.changeDetectorRef.markForCheck();
      }
    });

    // EXUI-8000
    const userInfo = safeJsonParse<UserInfo>(this.sessionStorageService.getItem('userDetails'), null);
    const userRoles = userInfo?.roles || [];
    this.allowMoving = this.caseField.acls?.some(acl => userRoles.includes(acl.role) && acl.update) ?? false;
    this.icp_jurisdictions = this.abstractConfig.getIcpJurisdictions();
    this.icpEnabled = true;
  }

  public ngAfterViewInit(): void {
    const slider = this.elementRef.nativeElement.querySelector('.slider');
    const documentTreeContainer = this.elementRef.nativeElement.querySelector('.document-tree-container');

    if (!slider || !documentTreeContainer) {
      return;
    }

    const mousedown$ = fromEvent<MouseEvent>(slider, 'mousedown');
    const mousemove$ = fromEvent<MouseEvent>(document, 'mousemove');
    const mouseup$ = fromEvent<MouseEvent>(document, 'mouseup');
    const drag$ = mousedown$.pipe(
      switchMap(
        (start) => {
          const x = start.clientX;
          const documentTreeContainerWidth = documentTreeContainer.getBoundingClientRect().width;
          return mousemove$.pipe(map(move => {
            move.preventDefault();
            return {
              dx: move.clientX - x,
              documentTreeContainerWidth
            };
          }),
          takeUntil(mouseup$));
        }
      )
    );

    drag$.pipe(takeUntil(this.destroy$)).subscribe(pos => {
      const calculatedWidth = ((pos.documentTreeContainerWidth + pos.dx) * 100) / slider.parentElement.getBoundingClientRect().width;
      documentTreeContainer.setAttribute('style', `width: ${calculatedWidth}%`);
    });
  }

  public setMediaViewerFile(document: DocumentTreeNode): void {
    const documentDetails = {
      document_binary_url: document.document_binary_url,
      document_filename: document.document_filename,
      content_type: document.content_type
    };
    if (this.documentManagementService.isHtmlDocument(documentDetails)) {
      this.mediaViewerRenderId++;
      this.destroyMediaViewer();
      const documentBinaryUrl = this.documentManagementService.getDocumentBinaryUrl(documentDetails);
      if (documentBinaryUrl) {
        this.currentDocument = undefined;
        this.windowService.openOnNewTab(documentBinaryUrl);
        return;
      }
    }

    const mediaViewerInfo = this.documentManagementService.getMediaViewerInfo(documentDetails);
    this.currentDocument = JSON.parse(mediaViewerInfo);
    void this.renderMediaViewer();
  }

  public moveDocument(data: { document: DocumentTreeNode, newCategory: string }): void {
    const cid = this.route.snapshot.paramMap.get(CaseFileViewFieldComponent.PARAM_CASE_ID);
    const loadingToken = this.loadingService.register();
    this.caseFileViewService.updateDocumentCategory(cid, this.caseVersion, data.document.attribute_path, data.newCategory)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loadingService.unregister(loadingToken);
        }),
        catchError((err) => {
          this.errorMessages = [this.moveDocumentError(err)];
          this.changeDetectorRef.markForCheck();
          return of(null);
        }),
      )
      .subscribe(res => {
        if (res) {
          this.resetErrorMessages();
          this.reloadPage();
        }
      });
  }

  public reloadPage(): void {
    location.reload();
  }

  public resetErrorMessages(): void {
    this.errorMessages = [];
  }

  public ngOnDestroy(): void {
    this.mediaViewerRenderId++;
    this.destroy$.next();
    this.destroy$.complete();
    this.destroyMediaViewer();
    if (this.categoriesAndDocumentsSubscription) {
      this.categoriesAndDocumentsSubscription.unsubscribe();
    }
  }

  public isIcpEnabled(): boolean {
    return this.icpEnabled && ((this.icp_jurisdictions?.length < 1) || this.icp_jurisdictions.includes(
      this.caseNotifier?.cachedCaseView?.case_type?.jurisdiction.id));
  }

  private async renderMediaViewer(): Promise<void> {
    const renderId = ++this.mediaViewerRenderId;
    this.destroyMediaViewer();
    this.changeDetectorRef.detectChanges();

    let viewer: Awaited<ReturnType<MediaViewerModuleService['loadMediaViewer']>>;
    try {
      viewer = await this.mediaViewerModuleService.loadMediaViewer();
    } catch {
      if (renderId === this.mediaViewerRenderId) {
        this.errorMessages = ['The document viewer could not be loaded. Please try again.'];
        this.changeDetectorRef.markForCheck();
      }
      return;
    }

    if (renderId !== this.mediaViewerRenderId || !this.currentDocument || !this.mediaViewerHost) {
      return;
    }

    this.mediaViewerComponentRef = this.mediaViewerHost.createComponent(viewer.componentType, {
      ngModuleRef: this.mediaViewerModuleService.getModuleRef(viewer.moduleType)
    });
    this.mediaViewerComponentRef.setInput('url', this.currentDocument.document_binary_url);
    this.mediaViewerComponentRef.setInput('downloadFileName', this.currentDocument.document_filename);
    this.mediaViewerComponentRef.setInput('showToolbar', true);
    this.mediaViewerComponentRef.setInput('contentType', this.currentDocument.content_type);
    this.mediaViewerComponentRef.setInput('enableAnnotations', true);
    this.mediaViewerComponentRef.setInput('enableRedactions', true);
    this.mediaViewerComponentRef.setInput('height', '94.5vh');
    this.mediaViewerComponentRef.setInput('caseId', this.caseId);
    this.mediaViewerComponentRef.setInput('multimediaPlayerEnabled', true);
    this.mediaViewerComponentRef.setInput('enableICP', this.isIcpEnabled());
  }

  private destroyMediaViewer(): void {
    this.mediaViewerHost?.clear();
    this.mediaViewerComponentRef = undefined;
  }

  private moveDocumentError(err: unknown): string {
    const defaultMsg = 'We couldn\'t move the document. Please try again.';

    if (!(err instanceof HttpErrorResponse)) {
      return defaultMsg;
    }

    switch (err.status) {
      case HttpStatusCode.BadRequest:
      // e.g. malformed PUT, invalid attribute_path, invalid target category
        return 'The request was invalid. Check the document path and destination folder.';
      case HttpStatusCode.Conflict:
      // optimistic concurrency / stale case version
        return 'This case changed since you opened it. Refresh and try again.';
      case HttpStatusCode.NotFound:
        return 'The document or destination folder could not be found.';
      case HttpStatusCode.Forbidden:
      case HttpStatusCode.Unauthorized:
        return 'You do not have permission to move this document to the selected folder.';
      case HttpStatusCode.ServiceUnavailable:
      case HttpStatusCode.GatewayTimeout:
        return 'The service is temporarily unavailable. Please try again in a moment.';
      default:
      // Any other status (including 500)
        return defaultMsg;
    }
  }
}
