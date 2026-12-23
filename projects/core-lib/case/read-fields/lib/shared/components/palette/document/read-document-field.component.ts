import { ChangeDetectorRef, Component, OnDestroy, Optional } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { defer, EMPTY, Subscription } from 'rxjs';
import { catchError, take, throwIfEmpty } from 'rxjs/operators';
import { DocumentManagementService } from '../../../services/document-management/document-management.service';
import { WindowService } from '../../../services/window/window.service';
import { CasesService, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { AbstractFieldReadComponent } from '../base-field/abstract-field-read.component';

@Component({
  selector: 'ccd-read-document-field',
  templateUrl: './read-document-field.html',
  standalone: false
})
export class ReadDocumentFieldComponent extends AbstractFieldReadComponent implements OnDestroy {

  public refreshView(): void {
    this.changeDetectorRef?.detectChanges();
  }

  public caseViewSubscription: Subscription;
  private pendingHandoff: ReturnType<WindowService['openOnNewTabWithDeferredMessage']>;

  constructor(
    private readonly windowService: WindowService,
    private readonly documentManagement: DocumentManagementService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly casesService: CasesService,
    @Optional() private readonly changeDetectorRef?: ChangeDetectorRef
  ) {
    super();
  }

  public showMediaViewer(): void {
    const documentFieldValue = this.caseField?.value;
    if (!documentFieldValue) {
      return;
    }

    // HTML is rendered directly and needs no case lookup; keeping the open in this click
    // handler also preserves the browser's transient user activation.
    if (this.documentManagement.isHtmlDocument(documentFieldValue)) {
      this.openMediaViewer(documentFieldValue);
      return;
    }

    const caseId = this.route.snapshot.params['cid'];
    if (!caseId) {
      this.openMediaViewer(documentFieldValue);
      return;
    }
    if (this.caseViewSubscription && !this.caseViewSubscription.closed) {
      return;
    }

    if (!this.documentManagement.getDocumentBinaryUrl(documentFieldValue)) {
      this.windowService.alert('Unable to open this document because its URL is invalid.');
      return;
    }

    const token = FieldsUtils.createToken();
    const handoff = this.windowService.openOnNewTabWithDeferredMessage(this.getMediaViewerUrl(token), token);
    if (!handoff) {
      this.windowService.alert('The document viewer was blocked. Allow pop-ups for this site and try again.');
      return;
    }

    this.pendingHandoff = handoff;
    this.caseViewSubscription = defer(() => this.casesService.getCaseViewV2(caseId)).pipe(
      take(1),
      throwIfEmpty(() => new Error('The case details request returned no case.')),
      catchError(() => {
        handoff.cancel();
        if (this.pendingHandoff === handoff) this.pendingHandoff = undefined;
        this.windowService.alert('Unable to load case details for this document. Please try again.');
        return EMPTY;
      })
    ).subscribe(caseView => {
      const jurisdiction = caseView?.case_type?.jurisdiction?.id;
      if (!caseView?.case_id || !jurisdiction) {
        handoff.cancel();
        if (this.pendingHandoff === handoff) this.pendingHandoff = undefined;
        this.windowService.alert('Unable to load case details for this document. Please try again.');
        return;
      }

      const mergedInfo = { ...documentFieldValue, id: caseView.case_id, jurisdiction };
      handoff.deliver(this.documentManagement.getMediaViewerInfo(mergedInfo));
      if (this.pendingHandoff === handoff) this.pendingHandoff = undefined;
      this.caseViewSubscription = undefined;
    });
    if (this.caseViewSubscription.closed) {
      this.caseViewSubscription = undefined;
    }
  }

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public openMediaViewer(documentFieldValue: any): void {
    const documentBinaryUrl = this.documentManagement.getDocumentBinaryUrl(documentFieldValue);
    const isHtmlDocument = this.documentManagement.isHtmlDocument(documentFieldValue);
    if (!documentBinaryUrl) {
      this.windowService.alert('Unable to open this document because its URL is invalid.');
      return;
    }
    if (isHtmlDocument) {
      // HTML files are opened directly in a separate tab; all other types continue to use media viewer.
      this.windowService.openOnNewTab(documentBinaryUrl);
      return;
    }

    const token = FieldsUtils.createToken();
    const payload = this.documentManagement.getMediaViewerInfo(documentFieldValue);
    this.windowService.openOnNewTabWithMessage(this.getMediaViewerUrl(token), payload, token);
  }

  public getMediaViewerUrl(token: string): string {
    const routerMediaViewer = this.router.createUrlTree(
      ['/media-viewer'],
      { queryParams: { mvToken: token } }
    );
    return routerMediaViewer.toString();
  }

  public ngOnDestroy(): void {
    if (this.caseViewSubscription) {
      this.caseViewSubscription.unsubscribe();
    }
    this.pendingHandoff?.cancel();
    this.pendingHandoff = undefined;
  }
}
