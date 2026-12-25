import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Input, ViewChild, ViewContainerRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogModule } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import {
  AbstractAppConfig,
  AuthService,
  CaseField,
  CaseNotifier,
  FieldType,
  FormatTranslatorService,
  HttpErrorService,
  HttpService,
  LoadingService,
  SessionStorageService
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CaseFileViewService,
  CaseFlagStateService,
  CommonDataService,
  DocumentManagementService,
  FieldReadModule,
  READ_FIELD_RESOLVER,
  WindowService
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { EffectsModule } from '@ngrx/effects';
import { ReducerManager, Store, StoreModule } from '@ngrx/store';
import { of, throwError } from 'rxjs';
import { connectFixtureViewer } from './search-viewer-session';
import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { CaseHistoryViewerFieldComponent, HistoryReadModule } from '@hmcts/rpx-xui-core-lib/case/history-read';
import { LinkCasesFromReasonValuePipe, LinkCasesReasonValuePipe, LinkedCasesService, ReadLinkedCasesFieldComponent } from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';
import { ReadQueryManagementFieldComponent } from '@hmcts/rpx-xui-core-lib/case/query-read';
import { ReadCaseFlagFieldComponent } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import { CaseFileViewFieldComponent, FileViewReadModule } from '@hmcts/rpx-xui-core-lib/case/file-view-read';
import {
  CasePaymentHistoryViewerFieldComponent,
  WaysToPayFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/payment-read';
import { CaseFlagStateService as EditorCaseFlagStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-flag-state.service';
import { CaseFileViewFieldComponent as EditorFileView } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-file-view/case-file-view-field.component';
import { ReadCaseFlagFieldComponent as EditorFlags } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/read-case-flag-field.component';
import { CaseHistoryViewerFieldComponent as EditorHistory } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/history/case-history-viewer-field.component';
import { ReadLinkedCasesFieldComponent as EditorLinkedCases } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/read-linked-cases-field.component';
import { LinkedCasesService as EditorLinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services/linked-cases.service';
import { CasePaymentHistoryViewerFieldComponent as EditorPayment } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/payment/case-payment-history-viewer-field.component';
import { ReadQueryManagementFieldComponent as EditorQueries } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/read-query-management-field.component';
import { WaysToPayFieldComponent as EditorWaysToPay } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/waystopay/waystopay-field.component';
import { CaseFileViewService as EditorCaseFileViewService } from '../../projects/core-lib/case/editor-source/lib/shared/services/case-file-view/case-file-view.service';
import { SearchResultReadResolver } from '../../projects/core-lib/case/search-results/search-result-read-resolver';
import { CommonDataService as EditorCommonDataService } from '../../projects/core-lib/case/editor-source/lib/shared/services/common-data-service/common-data-service';
import { MediaViewerModuleService } from '../../projects/core-lib/case/file-view-read/lib/case-file-view/media-viewer-module.service';

export const registered = true;

@Component({ template: '<ng-container #outlet></ng-container>' })
class ReadHost {
  @ViewChild('outlet', { read: ViewContainerRef, static: true })
  public outlet: ViewContainerRef;
}

function fileViewField(): CaseField {
  const field = new CaseField();
  field.id = 'caseFileView';
  field.field_type = { type: 'ComponentLauncher' } as FieldType;
  field.display_context_parameter = '#ARGUMENT(READ,CaseFileView)';
  field.acls = [];
  return field;
}

@Component({
  imports: [FieldReadModule],
  providers: [{ provide: READ_FIELD_RESOLVER, useClass: SearchResultReadResolver }],
  template: '<ccd-field-read [caseField]="field"></ccd-field-read>'
})
class FileViewHost {
  @Input() public field = fileViewField();
}

function configureFileViewReader() {
  TestBed.configureTestingModule({
    imports: [StoreModule.forRoot({}), EffectsModule.forRoot([]), FileViewReadModule, MatDialogModule],
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([(request, next) =>
        next(request.clone({ setHeaders: { 'X-Read-Host': 'original' } }))
      ])),
      provideHttpClientTesting(),
      CaseFileViewService,
      DocumentManagementService,
      WindowService,
      HttpService,
      HttpErrorService,
      LoadingService,
      { provide: AuthService, useValue: {} },
      { provide: CaseNotifier, useValue: {} },
      { provide: SessionStorageService, useValue: { getItem: (): string | null => null } },
      { provide: RpxTranslationService, useValue: { getTranslation$: (text: string) => of(text) } },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ cid: 'fixture-case' }) } } },
      {
        provide: AbstractAppConfig,
        useValue: {
          getCategoriesAndDocumentsUrl: () => '/fixture/categories',
          getIcpJurisdictions: (): string[] => []
        }
      }
    ]
  });
}

async function startReader(fixture: ComponentFixture<FileViewHost>) {
  fixture.detectChanges();
  const read = () => fixture.debugElement.query(By.directive(CaseFileViewFieldComponent));
  await expect.poll(read, { timeout: 5_000 }).toBeTruthy();
  fixture.detectChanges();
  return read();
}

describe('Advanced search readers', () => {
  it('uses the original full-editor constructors and shared service tokens', () => {
    expect(EditorFileView).toBe(CaseFileViewFieldComponent);
    expect(EditorLinkedCases).toBe(ReadLinkedCasesFieldComponent);
    expect(EditorQueries).toBe(ReadQueryManagementFieldComponent);
    expect(EditorPayment).toBe(CasePaymentHistoryViewerFieldComponent);
    expect(EditorHistory).toBe(CaseHistoryViewerFieldComponent);
    expect(EditorWaysToPay).toBe(WaysToPayFieldComponent);
    expect(EditorFlags).toBe(ReadCaseFlagFieldComponent);
    expect(EditorCaseFileViewService).toBe(CaseFileViewService);
    expect(EditorCaseFlagStateService).toBe(CaseFlagStateService);
    expect(EditorCommonDataService).toBe(CommonDataService);
    expect(EditorLinkedCasesService).toBe(LinkedCasesService);
  });

  it('resolves two file readers through the owning host and retains transport and viewer state on teardown', async () => {
    try {
      configureFileViewReader();
      const store = TestBed.inject(Store);
      const reducers = TestBed.inject(ReducerManager);
      expect(reducers.value(undefined, { type: '[Fixture] Probe' })['media-viewer']).toBeUndefined();
      expect(connectFixtureViewer(store)).toHaveLength(0);
      const viewerModule = TestBed.inject(MediaViewerModuleService);
      const { moduleType } = await viewerModule.loadMediaViewer();
      viewerModule.getModuleRef(moduleType);
      const hostReducer = reducers.value;
      expect(hostReducer(undefined, { type: '[Fixture] Probe' })['media-viewer']).toBeDefined();
      const connections = connectFixtureViewer(store);
      expect(connections).toHaveLength(1);
      const first = TestBed.createComponent(FileViewHost);
      const second = TestBed.createComponent(FileViewHost);
      const http = TestBed.inject(HttpTestingController);
      const hostClient = TestBed.inject(HttpClient);
      const hostFileService = TestBed.inject(CaseFileViewService);
      const capture = (expected: number) => {
        const requests = http.match('/fixture/categories/fixture-case');
        expect(requests).toHaveLength(expected);
        for (const request of requests) {
          expect(request.request.method).toBe('GET');
          expect(request.request.headers.get('X-Read-Host')).toBe('original');
        }
        return requests;
      };

      const firstReader = await startReader(first);
      const secondReader = await startReader(second);
      // Each original file view subscribes once itself and once through its tree.
      const initialRequests = capture(4);
      for (const reader of [firstReader, secondReader]) {
        expect(reader.injector.get(HttpClient)).toBe(hostClient);
        expect(reader.injector.get(CaseFileViewService)).toBe(hostFileService);
        expect(reader.injector.get(Store)).toBe(store);
        expect(reader.nativeElement.textContent).toContain('Case file');
      }

      first.destroy();
      expect(initialRequests.filter(request => request.cancelled)).toHaveLength(2);
      expect(reducers.value).toBe(hostReducer);
      const previous = secondReader.componentInstance;
      second.componentRef.setInput('field', fileViewField());
      second.detectChanges();
      await expect.poll(() => second.debugElement.query(By.directive(CaseFileViewFieldComponent))?.componentInstance)
        .not.toBe(previous);
      const reloaded = await startReader(second);
      expect(initialRequests.every(request => request.cancelled)).toBe(true);
      const replacementRequests = capture(2);
      expect(reloaded.injector.get(HttpClient)).toBe(hostClient);
      expect(reloaded.injector.get(CaseFileViewService)).toBe(hostFileService);
      expect(reducers.value).toBe(hostReducer);
      expect(connections).toHaveLength(1);
      second.destroy();
      expect(replacementRequests.every(request => request.cancelled)).toBe(true);
      http.verify();
    } finally {
      try {
        TestBed.resetTestingModule();
      } finally {
        vi.unstubAllGlobals();
      }
    }
  });

  it('shows the generic case-file error when an authorized folder move returns an untyped failure', async () => {
    configureFileViewReader();
    TestBed.configureTestingModule({ providers: [provideNoopAnimations(), FormatTranslatorService] });
    TestBed.overrideProvider(SessionStorageService, {
      useValue: { getItem: (key: string) => key === 'userDetails' ? JSON.stringify({ roles: ['caseworker'] }) : null }
    });

    try {
      expect(connectFixtureViewer(TestBed.inject(Store))).toHaveLength(0);

      const fileService = TestBed.inject(CaseFileViewService);
      const filename = 'Lager encyclopedia.pdf';
      const attributePath = 'caseDocuments.lager';
      vi.spyOn(fileService, 'getCategoriesAndDocuments').mockReturnValue(of({
        case_version: 7,
        categories: [
          {
            category_id: 'beers', category_name: 'Beers', category_order: 1,
            documents: [{
              document_filename: filename,
              document_url: '/fixture/lager',
              document_binary_url: '/fixture/lager/binary',
              attribute_path: attributePath,
              upload_timestamp: '2026-11-03T12:00:00Z',
              content_type: 'application/pdf'
            }],
            sub_categories: []
          },
          { category_id: 'wines', category_name: 'Wines', category_order: 2, documents: [], sub_categories: [] }
        ],
        uncategorised_documents: []
      }));
      const updateCategory = vi.spyOn(fileService, 'updateDocumentCategory')
        .mockReturnValue(throwError(() => ({ status: 503 })));

      const field = fileViewField();
      field.acls = [{ role: 'caseworker', create: false, read: true, update: true, delete: false }];
      const fixture = TestBed.createComponent(FileViewHost);
      fixture.componentRef.setInput('field', field);
      await startReader(fixture);

      const tree = page.getByRole('tree', { name: 'Case documents', exact: true });
      const beersToggle = page.getByRole('button', { name: 'Beers folder, 1 documents', exact: true });
      const beersFolder = tree.getByRole('treeitem').filter({ has: beersToggle });
      await beersToggle.click();
      await beersFolder.getByRole('button', { name: `More options for ${filename}`, exact: true }).click();
      await page.getByRole('menuitem', { name: 'Change folder', exact: true }).click();

      const dialog = page.getByRole('dialog');
      await dialog.getByRole('radio', { name: 'Folder icon Wines', exact: true }).click();
      await dialog.getByRole('button', { name: 'Save', exact: true }).click();
      await expect.poll(() => updateCategory).toHaveBeenCalledExactlyOnceWith('fixture-case', 7, attributePath, 'wines');

      const error = page.getByRole('alert').getByRole('button', {
        name: "We couldn't move the document. Please try again.", exact: true
      });
      await expect.element(error).toBeVisible();
      await expect.element(beersFolder.getByRole('button', { name: filename, exact: true })).toBeVisible();
    } finally {
      try {
        TestBed.resetTestingModule();
      } finally {
        vi.unstubAllGlobals();
      }
    }
  });

  it('renders real event history through the exported read scope', () => {
    TestBed.configureTestingModule({
      imports: [HistoryReadModule],
      providers: [
        provideRouter([]),
        FormatTranslatorService,
        { provide: SessionStorageService, useValue: { getItem: () => '{}' } },
        { provide: RpxTranslationService, useValue: { getTranslation$: (text: string) => of(text) } }
      ]
    });
    const fixture = TestBed.createComponent(CaseHistoryViewerFieldComponent);
    fixture.componentInstance.caseField = {
      value: [{
        id: 25,
        timestamp: '2025-01-01T10:30:00Z',
        event_name: 'Example event',
        state_id: 'Open',
        user_first_name: 'Example',
        user_last_name: 'User'
      }]
    } as typeof fixture.componentInstance.caseField;
    fixture.detectChanges();
    const anchor: HTMLAnchorElement = fixture.nativeElement.querySelector('a.event-link');
    expect(anchor.textContent).toContain('Example event');
    expect(anchor.getAttribute('href')).toBe('/event/25/history');
    expect(anchor.target).toBe('_blank');
  });

  it('reports the missing caller provider when a host requests file view without it', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const host = TestBed.createComponent(ReadHost);
    host.detectChanges();
    expect(() => host.componentInstance.outlet.createComponent(CaseFileViewFieldComponent))
      .toThrow(`NG0201: No provider found for \`${CaseFileViewService.name}\``);
  });

  it('shows the host linked-case reason in both existing table directions', () => {
    const linkedCases = {
      linkCaseReasons: [
        { key: 'CLR001', value_en: 'Progressed as part of this lead case' },
        { key: 'CLR002', value_en: 'Bail' },
        { key: 'CLR003', value_en: 'Other' }
      ]
    } as LinkedCasesService;
    const to = new LinkCasesReasonValuePipe(linkedCases);
    const from = new LinkCasesFromReasonValuePipe(linkedCases);
    expect(to.transform({ Reason: 'CLR003', OtherDescription: 'To test the other option' }))
      .toBe('Other - To test the other option');
    expect(from.transform({ reasonCode: 'CLR003', otherDescription: 'To test the other option' }))
      .toBe('Other - To test the other option');
  });
});
