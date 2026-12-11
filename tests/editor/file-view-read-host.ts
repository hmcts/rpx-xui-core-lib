import { Component, OnInit, ViewChild, ViewContainerRef } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialogModule } from '@angular/material/dialog';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { of, throwError } from 'rxjs';
import {
  AbstractAppConfig,
  CaseField,
  CaseNotifier,
  FormatTranslatorService,
  LoadingService,
  SessionStorageService
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFileViewFieldComponent, FileViewReadModule } from '@hmcts/rpx-xui-core-lib/case/file-view-read';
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

function initialDocuments(caseFileSearchParity = false): CategoriesAndDocuments {
  return Object.assign(new CategoriesAndDocuments(), {
    case_version: 7,
    categories: [
      category('beers', 'Beers', 1, [
        makeDocument('Lager encyclopedia.pdf', '/fixtures/lager.pdf', '2026-11-03T12:00:00.000Z'),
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
  TestBed.resetTestingModule();
  const windowActions: FileViewWindowAction[] = [];
  Object.assign(window, { __coreFileViewWindowActions: windowActions });
  if (!sessionStorage.getItem(DOCUMENTS_KEY)) {
    persistDocuments(initialDocuments(new URLSearchParams(location.search).has('case-file-search-parity')));
  }
  sessionStorage.setItem('userDetails', JSON.stringify({ roles: ['caseworker'] }));

  const state = new URLSearchParams(location.search).get('case-file');
  const caseFileViewService = {
    getCategoriesAndDocuments: () => state === 'unavailable'
      ? throwError(() => new Error('categories unavailable'))
      : of(state === 'empty' ? new CategoriesAndDocuments() : readDocuments()),
    updateDocumentCategory: (caseId: string, caseVersion: number, attributePath: string, newCategory: string) => {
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
  const documentManagementService = {
    isHtmlDocument: () => false,
    getDocumentBinaryUrl: (value: { document_binary_url?: string }) => value.document_binary_url ?? '',
    getMediaViewerInfo: (value: object) => JSON.stringify(value)
  };

  await TestBed.configureTestingModule({
    imports: [FileViewReadModule, MatDialogModule, StoreModule.forRoot({}), EffectsModule.forRoot([])],
    declarations: [FileViewReadBrowserHost],
    providers: [
      provideRouter([]),
      provideNoopAnimations(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'case-1' } } } },
      { provide: CaseFileViewService, useValue: caseFileViewService },
      { provide: DocumentManagementService, useValue: documentManagementService },
      { provide: LoadingService, useValue: { register: (): string => 'file-view-loading', unregister: (): void => undefined } },
      { provide: SessionStorageService, useValue: { getItem: (key: string) => sessionStorage.getItem(key) } },
      { provide: WindowService, useValue: {
        openOnNewTab: (url: string): void => { windowActions.push({ action: 'openOnNewTab', url }); },
        openOnNewTabWithMessage: (url: string, message: string, token: string): void => {
          windowActions.push({ action: 'openOnNewTabWithMessage', url, message, token });
        }
      } },
      { provide: CaseNotifier, useValue: { cachedCaseView: { case_type: { jurisdiction: { id: 'PUBLIC' } } } } },
      { provide: AbstractAppConfig, useValue: { getIcpJurisdictions: (): string[] => [] } },
      { provide: FormatTranslatorService, useClass: FormatTranslatorService },
      { provide: RpxTranslationService, useValue: { language: 'en', language$: of('en'), getTranslation$: (value: string) => of(value) } }
    ]
  }).compileComponents();

  const fixture = TestBed.createComponent(FileViewReadBrowserHost);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await Promise.resolve();
  fixture.detectChanges();
}
