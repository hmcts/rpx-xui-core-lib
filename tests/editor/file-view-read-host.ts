import { Component, ComponentRef, NgZone, OnInit, provideZoneChangeDetection, ViewChild, ViewContainerRef, ViewEncapsulation } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { MatDialogModule } from '@angular/material/dialog';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { enableDebugTools } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { defer, of, Subject, throwError } from 'rxjs';
import {
  AbstractAppConfig,
  CaseField,
  CaseNotifier,
  FormatTranslatorService,
  HttpService,
  LoadingService,
  SessionStorageService
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PaletteModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseFileViewFieldComponent, FileViewReadModule } from '@hmcts/rpx-xui-core-lib/case/file-view-read';
import { RpxTranslationModule as LegacyRpxTranslationModule } from 'rpx-xui-translation';
import {
  CaseFileViewCategory,
  CaseFileViewDocument,
  CaseFileViewService,
  CategoriesAndDocuments,
  DocumentManagementService,
  WindowService
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';

const DOCUMENTS_KEY = 'core-file-view-documents';
const DOCUMENT_MOVES_KEY = 'core-file-view-moves';
type FileViewWindowAction = { action: 'openOnNewTab'; url: string } |
  { action: 'openOnNewTabWithMessage'; url: string; message: string; token: string };

@Component({
  selector: 'xui-media-viewer-styles-host',
  template: '',
  styleUrls: ['./media-viewer.scss'],
  encapsulation: ViewEncapsulation.None,
  standalone: false
})
class MediaViewerStylesHost {}

@Component({
  selector: 'xui-file-view-read-browser-host',
  template: '<ng-container #fileView></ng-container>',
  standalone: false
})
class FileViewReadBrowserHost implements OnInit {
  @ViewChild('fileView', { read: ViewContainerRef, static: true })
  private fileView: ViewContainerRef;
  public caseField = Object.assign(new CaseField(), {
    acls: [{ role: 'caseworker', update: !new URLSearchParams(location.search).has('read-only') }]
  });

  public ngOnInit(): void {
    this.fileView.createComponent(CaseFileViewFieldComponent).instance.caseField = this.caseField;
  }
}

@Component({
  standalone: false,
  template: `
    <ccd-field-read [caseField]="caseField"></ccd-field-read>
    <ccd-field-write [caseField]="caseField" [formGroup]="formGroup"></ccd-field-write>
  `
})
class CaseFilePaletteBrowserHost {
  readonly formGroup = new FormGroup({});
  readonly caseField = Object.assign(new CaseField(), {
    id: 'launcher',
    label: 'Case file',
    display_context: 'OPTIONAL',
    display_context_parameter: '#ARGUMENT(CaseFileView,READONLY)',
    field_type: { id: 'ComponentLauncher', type: 'ComponentLauncher' },
    value: null,
    acls: []
  });
}

function makeDocument(filename: string, path: string, uploaded: string): CaseFileViewDocument {
  return Object.assign(new CaseFileViewDocument(), {
    document_filename: filename,
    document_binary_url: `${location.origin}${path}`,
    attribute_path: `caseDocuments.${filename}`,
    upload_timestamp: uploaded,
    content_type: 'application/pdf'
  });
}

function category(id: string, name: string, order: number, documents: CaseFileViewDocument[]): CaseFileViewCategory {
  return Object.assign(new CaseFileViewCategory(), {
    category_id: id,
    category_name: name,
    category_order: order,
    documents,
    sub_categories: []
  });
}

function initialDocuments(caseFileSearchParity = false, caseFileMedia = false): CategoriesAndDocuments {
  return Object.assign(new CategoriesAndDocuments(), {
    case_version: 7,
    categories: [
      category('beers', 'Beers', 1, [
        makeDocument('Lager encyclopedia.pdf', caseFileMedia ? '/fixtures/case-file-media.pdf' : '/fixtures/lager.pdf', '2026-11-03T12:00:00.000Z'),
        makeDocument(caseFileSearchParity ? 'Ale encyclopedia.pdf' : 'Ale guide.pdf', '/fixtures/ale.pdf', '2026-11-02T12:00:00.000Z'),
        makeDocument(caseFileSearchParity ? 'Stout encyclopedia.pdf' : 'Stout notes.pdf', '/fixtures/stout.pdf', '2026-11-01T12:00:00.000Z')
      ]),
      category('wines', 'Wines', 2, [
        makeDocument('Red wine guide.pdf', '/fixtures/red-wine.pdf', '2026-10-28T12:00:00.000Z'),
        makeDocument('White wine guide.pdf', '/fixtures/white-wine.pdf', '2026-10-27T12:00:00.000Z'),
        makeDocument('Rosé guide.pdf', '/fixtures/rose.pdf', '2026-10-26T12:00:00.000Z'),
        makeDocument('Sparkling guide.pdf', '/fixtures/sparkling.pdf', '2026-10-25T12:00:00.000Z'),
        makeDocument('Fortified guide.pdf', '/fixtures/fortified.pdf', '2026-10-24T12:00:00.000Z')
      ])
    ],
    uncategorised_documents: []
  });
}

function readDocuments(): CategoriesAndDocuments {
  return JSON.parse(sessionStorage.getItem(DOCUMENTS_KEY)!) as CategoriesAndDocuments;
}

function persistDocuments(data: CategoriesAndDocuments): void {
  sessionStorage.setItem(DOCUMENTS_KEY, JSON.stringify(data));
}

function applyDocumentMove(attributePath: string, newCategory: string): void {
  const data = readDocuments();
  const flatten = (categories: CaseFileViewCategory[]): CaseFileViewCategory[] => categories.flatMap(item => [
    item,
    ...flatten(item.sub_categories ?? [])
  ]);
  const categories = flatten(data.categories ?? []);
  const source = categories.find(item => item.documents?.some(document => document.attribute_path === attributePath));
  const destination = categories.find(item => item.category_id === newCategory);
  if (!source || !destination) {
    throw new Error(`Cannot move case document ${attributePath} to category ${newCategory}`);
  }

  const documentIndex = source.documents.findIndex(document => document.attribute_path === attributePath);
  if (documentIndex < 0) {
    throw new Error(`Cannot find case document ${attributePath} in its source category`);
  }
  const [document] = source.documents.splice(documentIndex, 1);
  if (!document) {
    throw new Error(`Cannot remove case document ${attributePath} from its source category`);
  }
  destination.documents = [...(destination.documents ?? []), document];
  persistDocuments(data);
}

export async function createFileViewReadHost(): Promise<void> {
  const state = new URLSearchParams(location.search).get('case-file');
  const delayedFailure = state === 'delayed-unavailable';
  // Match Manage Cases' Zone-backed HTTP completion only for this delayed request.
  if (delayedFailure) {
    await import('zone.js');
  }
  TestBed.resetTestingModule();
  const rendersPalette = new URLSearchParams(location.search).has('case-file-palette');

  const rendersMediaViewer = new URLSearchParams(location.search).has('case-file-media');
  const windowActions: FileViewWindowAction[] = [];
  Object.assign(window, { __coreFileViewWindowActions: windowActions });
  if (!sessionStorage.getItem(DOCUMENTS_KEY)) {
    persistDocuments(initialDocuments(
      new URLSearchParams(location.search).has('case-file-search-parity'),
      rendersMediaViewer
    ));
  }
  sessionStorage.setItem('userDetails', JSON.stringify({ roles: ['caseworker'] }));

  const pendingCategories = new Subject<CategoriesAndDocuments>();
  let categoryRequests = 0;
  const caseFileViewService = {
    getCategoriesAndDocuments: () => {
      if (delayedFailure) {
        // Like HttpClient.get, each subscription starts a request.
        return defer(() => {
          categoryRequests++;
          return pendingCategories;
        });
      }
      return state === 'unavailable'
        ? throwError(() => new Error('categories unavailable'))
        : of(state === 'empty' ? new CategoriesAndDocuments() : readDocuments());
    },
    updateDocumentCategory: (caseId: string, caseVersion: number, attributePath: string, newCategory: string) => {
      if (state === 'move-untyped-failure') {
        return throwError(() => ({ status: 503 }));
      }
      if (state === 'move-conflict') {
        return throwError(() => new HttpErrorResponse({ status: 409 }));
      }
      const moves = JSON.parse(sessionStorage.getItem(DOCUMENT_MOVES_KEY) ?? '[]');
      moves.push({ caseId, caseVersion, attributePath, newCategory });
      sessionStorage.setItem(DOCUMENT_MOVES_KEY, JSON.stringify(moves));
      applyDocumentMove(attributePath, newCategory);
      return of(true);
    }
  };
  const legacyDocumentManagementService = {
    isHtmlDocument: () => false,
    getDocumentBinaryUrl: (value: { document_binary_url?: string }) => value.document_binary_url ?? '',
    getMediaViewerInfo: (value: object) => JSON.stringify(value)
  };
  const appConfig = {
    getAnnotationApiUrl: (): string => '/em-anno',
    getCdamExclusionList: (): string => '',
    getDocumentManagementUrl: (): string => '',
    getDocumentManagementUrlV2: (): string => '',
    getHrsUrl: (): string => '',
    getIcpJurisdictions: (): string[] => [],
    getRemoteDocumentManagementUrl: (): string => '',
    getRemoteHrsUrl: (): string => ''
  };
  const sessionStorageService = { getItem: (key: string) => sessionStorage.getItem(key) };
  // This rendered integration uses the production Core URL/content-type rules. Its HTTP dependency is not called here.
  const documentManagementService = rendersMediaViewer
    ? new DocumentManagementService({} as HttpService, appConfig as AbstractAppConfig, sessionStorageService as SessionStorageService)
    : legacyDocumentManagementService;

  await TestBed.configureTestingModule({
    imports: [
      FileViewReadModule,
      ...(rendersPalette ? [PaletteModule] : []),
      MatDialogModule,
      StoreModule.forRoot({}),
      EffectsModule.forRoot([]),
      ...(rendersMediaViewer ? [LegacyRpxTranslationModule.forRoot({
        baseUrl: '/translations',
        debounceTimeMs: 0,
        validity: { days: 1 },
        testMode: false
      })] : [])
    ],
    declarations: [FileViewReadBrowserHost, MediaViewerStylesHost, ...(rendersPalette ? [CaseFilePaletteBrowserHost] : [])],
    providers: [
      ...(delayedFailure ? [provideZoneChangeDetection()] : []),
      provideRouter([]),
      provideNoopAnimations(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'case-1' } } } },
      { provide: CaseFileViewService, useValue: caseFileViewService },
      { provide: DocumentManagementService, useValue: documentManagementService },
      { provide: LoadingService, useValue: { register: (): string => 'file-view-loading', unregister: (): void => undefined } },
      { provide: SessionStorageService, useValue: sessionStorageService },
      { provide: WindowService, useValue: {
        openOnNewTab: (url: string): void => { windowActions.push({ action: 'openOnNewTab', url }); },
        openOnNewTabWithMessage: (url: string, message: string, token: string): void => {
          windowActions.push({ action: 'openOnNewTabWithMessage', url, message, token });
        }
      } },
      { provide: CaseNotifier, useValue: { cachedCaseView: { case_type: { jurisdiction: { id: 'PUBLIC' } } } } },
      { provide: AbstractAppConfig, useValue: appConfig },
      { provide: FormatTranslatorService, useClass: FormatTranslatorService },
      { provide: RpxTranslationService, useValue: { language: 'en', language$: of('en'), getTranslation$: (value: string) => of(value) } }
    ]
  }).compileComponents();

  if (rendersMediaViewer) {
    const mediaViewerStylesFixture = TestBed.createComponent(MediaViewerStylesHost);
    document.body.appendChild(mediaViewerStylesFixture.nativeElement);
    mediaViewerStylesFixture.detectChanges();
  }

  const fixture = rendersPalette
    ? TestBed.createComponent(CaseFilePaletteBrowserHost)
    : TestBed.createComponent(FileViewReadBrowserHost);
  document.body.appendChild(fixture.nativeElement);
  if (delayedFailure) {
    const zone = TestBed.inject(NgZone);
    Object.assign(window, {
      __coreFailCategoryRequest: () => zone.run(() => {
        if (!NgZone.isInAngularZone()) {
          throw new Error('Expected a Zone-backed case-file request');
        }
        pendingCategories.error(new HttpErrorResponse({ status: 503 }));
        return categoryRequests;
      })
    });
    fixture.autoDetectChanges();
    return;
  }
  fixture.detectChanges();
  await Promise.resolve();
  fixture.detectChanges();
  if (rendersMediaViewer) {
    // This query flag can only render FileViewReadBrowserHost; the union is due to
    // the shared test helper also supporting the palette host.
    enableDebugTools(fixture.componentRef as ComponentRef<FileViewReadBrowserHost>);
    Object.assign(window, {
      __coreMediaViewerInputs: () => {
        const element = fixture.nativeElement.querySelector('mv-media-viewer');
        const debugTools = (window as Window & { ng?: { getComponent<T>(element: Element): T | null } }).ng;
        const component = element && debugTools?.getComponent<{
          url: string;
          downloadFileName: string;
          contentType: string;
          showToolbar: boolean;
          caseId: string;
        }>(element);
        if (!component) return null;
        return {
          url: component.url,
          downloadFileName: component.downloadFileName,
          contentType: component.contentType,
          showToolbar: component.showToolbar,
          caseId: component.caseId
        };
      }
    });
  }
}
