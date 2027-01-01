import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { CaseListModule, TableConfig } from '@hmcts/rpx-xui-core-lib/ui/case-list';

interface CaseRow {
  case_id?: string | number | null;
  reference: string;
  name: string;
  created: string;
}

interface ToolkitCaseRow {
  case_id: string;
  caseCreatedDate: string | null;
  caseDueDate: string;
  caseRef: string;
  petFirstName: string;
  petLastName: string;
  respFirstName: string;
  respLastName: string;
  sRef: string;
}

@Component({
  selector: 'core-test-host',
  imports: [CaseListModule],
  template: `<main>
    <h1>Case list diagnostic</h1>
    <button type="button" (click)="translations.language = 'cy'">Cymraeg</button>
    <ccd-case-list [caption]="'Primary cases'" [cases]="cases" [tableConfig]="tableConfig"
      [selectionEnabled]="true" [selectedCases]="selected" [currentPageNo]="page"
      [totalResultsCount]="cases.length" [pageSize]="2"
      (selection)="selected = $event" (pageChange)="page = $event"></ccd-case-list>
    @if (dualPaginationMode) {
      <ccd-case-list [caption]="'Secondary paginated cases'" [cases]="secondaryCases" [tableConfig]="tableConfig"
        [currentPageNo]="secondaryPage" [totalResultsCount]="secondaryCases.length" [pageSize]="2"
        (pageChange)="secondaryPage = $event"></ccd-case-list>
      <output data-testid="secondary-page">{{secondaryPage}}</output>
    }
    <output data-testid="page">{{page}}</output>
    <output data-testid="selected-count">{{selected.length}}</output>
    <output data-testid="secondary-selected-count">{{secondarySelected.length}}</output>
    <output data-testid="secondary-selected-rows">{{serializeSelection(secondarySelected)}}</output>
    <ccd-case-list [caption]="'Secondary cases'" [cases]="secondaryCases" [tableConfig]="tableConfig"
      idValue="secondary"
      [selectionEnabled]="true" [selectedCases]="secondarySelected"
      (selection)="secondarySelected = $event"></ccd-case-list>
    <ccd-case-list [caption]="'Collision cases'" [cases]="collisionCases" [tableConfig]="tableConfig"
      idValue="all" [selectionEnabled]="true" [selectedCases]="collisionSelected"
      (selection)="collisionSelected = $event"></ccd-case-list>
    <output data-testid="collision-selected-count">{{collisionSelected.length}}</output>
    <output data-testid="collision-selected-rows">{{serializeSelection(collisionSelected)}}</output>
    <ccd-case-list [caption]="'First delimiter scope'" [cases]="firstDelimiterCases" [tableConfig]="tableConfig"
      idValue="a-b" [selectionEnabled]="true"></ccd-case-list>
    <ccd-case-list [caption]="'Second delimiter scope'" [cases]="secondDelimiterCases" [tableConfig]="tableConfig"
      idValue="a" [selectionEnabled]="true"></ccd-case-list>
    <ccd-case-list [caption]="'Read-only cases'" [cases]="cases" [tableConfig]="tableConfig"></ccd-case-list>
    <ccd-case-list [caption]="'Toolkit date formats'" [cases]="formatCases" [tableConfig]="formatTableConfig"></ccd-case-list>
    <ccd-case-list [caption]="'Toolkit source cases'" [cases]="toolkitCases" [tableConfig]="toolkitTableConfig"
      [selectionEnabled]="true" [selectedCases]="toolkitSelected" idValue="toolkit-source"
      (selection)="recordToolkitSelection($event)"></ccd-case-list>
    <output data-testid="toolkit-selected-count">{{toolkitSelected.length}}</output>
    <output data-testid="toolkit-selection-events">{{toolkitSelectionEvidence}}</output>
    <ccd-case-list [caption]="'Toolkit source cases without selection'" [cases]="toolkitCases"
      [tableConfig]="toolkitTableConfig"></ccd-case-list>
    <ccd-case-list [caption]="'Empty cases'" [cases]="emptyCases" [tableConfig]="tableConfig"
      idValue="empty"
      [selectionEnabled]="true" [selectedCases]="emptySelected"
      (selection)="emptySelected = $event; emptySelectionEvents = emptySelectionEvents + 1"></ccd-case-list>
    <output data-testid="empty-selection-events">{{emptySelectionEvents}}</output>
    <ccd-case-list [caption]="'Unspecified cases'" [cases]="$any(undefinedCases)" [tableConfig]="tableConfig"
      idValue="unspecified"
      [selectionEnabled]="true" [selectedCases]="undefinedSelected"
      (selection)="undefinedSelected = $event"></ccd-case-list>
  </main>`,
})
class CaseListGallery {
  readonly dualPaginationMode = new URLSearchParams(window.location.search).has('dual-pagination');
  secondaryPage = 1;
  constructor(readonly translations: RpxTranslationService) {}
  serializeSelection(selection: CaseRow[]): string { return JSON.stringify(selection); }
  readonly cases: CaseRow[] = [
    { case_id: 'case-1001', reference: 'REF-1001', name: 'Synthetic Case One', created: '2024-01-10T12:00:00Z' },
    { case_id: 'case-1002', reference: 'REF-1002', name: 'Synthetic Case Two', created: '2024-02-11T12:00:00Z' },
    { case_id: '1234567890123456', reference: 'REF-1003', name: 'Synthetic Case Three', created: '2024-03-12T12:00:00Z' },
    { case_id: 'secondary-case-2001', reference: 'REF-1004', name: 'Synthetic Scope Collision Case', created: '2024-03-12T12:00:00Z' },
  ];
  readonly secondaryCases: CaseRow[] = [
    { case_id: 'case-2001', reference: 'REF-2001', name: 'Synthetic Secondary Case', created: '2024-04-13T12:00:00Z' },
    { case_id: 0, reference: 'REF-2002', name: 'Synthetic Zero Case', created: '2024-04-14T12:00:00Z' },
    { reference: 'REF-2003', name: 'Synthetic Unidentified Case', created: '2024-04-15T12:00:00Z' },
    { case_id: 2, reference: 'REF-2004', name: 'Synthetic Numeric Case', created: '2024-04-15T12:00:00Z' },
    { case_id: 'all', reference: 'REF-2005', name: 'Synthetic Reserved Case', created: '2024-04-15T12:00:00Z' },
    { case_id: null, reference: 'REF-2006', name: 'Synthetic Null Case', created: '2024-04-15T12:00:00Z' },
    { case_id: '', reference: 'REF-2007', name: 'Synthetic Empty ID Case', created: '2024-04-15T12:00:00Z' },
    { case_id: '0', reference: 'REF-2008', name: 'Synthetic Secondary String Zero Case', created: '2024-04-15T12:00:00Z' },
  ];
  readonly collisionCases: CaseRow[] = [
    { case_id: 'secondary', reference: 'REF-3001', name: 'Synthetic Header Collision Case', created: '2024-04-15T12:00:00Z' },
    { case_id: '0', reference: 'REF-3002', name: 'Synthetic String Zero Case', created: '2024-04-15T12:00:00Z' },
    { reference: 'REF-3003', name: 'Synthetic Collision Unidentified Case', created: '2024-04-15T12:00:00Z' },
    { case_id: 'all', reference: 'REF-3004', name: 'Synthetic Collision Reserved Case', created: '2024-04-15T12:00:00Z' },
  ];
  readonly firstDelimiterCases: CaseRow[] = [
    { case_id: 'c', reference: 'REF-4001', name: 'Synthetic First Delimiter Case', created: '2024-04-15T12:00:00Z' },
  ];
  readonly secondDelimiterCases: CaseRow[] = [
    { case_id: 'b-c', reference: 'REF-4002', name: 'Synthetic Second Delimiter Case', created: '2024-04-15T12:00:00Z' },
  ];
  readonly emptyCases: CaseRow[] = [];
  readonly undefinedCases: CaseRow[] | undefined;
  readonly formatCases = [
    { case_id: 'format-null', created: null, submittedAt: null, reference: 'NULL-DATES' },
    { case_id: 'format-values', created: '2021-04-17T12:00:00.000Z', submittedAt: '2019-12-14T16:19:29.379Z', reference: 'FORMATTED-DATES' },
  ];
  readonly toolkitCases: ToolkitCaseRow[] = [
    {
      case_id: 'c111111',
      caseCreatedDate: null,
      caseDueDate: '2021-04-17T23:58:28.201Z',
      caseRef: 'd2e373c6-4e6a-4a01-88b1-983b4a6bdbd7',
      petFirstName: 'Vaughn',
      petLastName: 'Nikolaus',
      respFirstName: 'Nathen',
      respLastName: 'Gusikowski',
      sRef: 'a571547f-3e56-4905-aa57-d7870e18d1dd',
    },
    {
      case_id: 'c222222',
      caseCreatedDate: '2019-12-14T16:19:29.379Z',
      caseDueDate: '2021-03-31T15:10:55.597Z',
      caseRef: '5f5f0779-a71f-49c7-991b-fb2bedd41a94',
      petFirstName: 'Tamara',
      petLastName: 'Hodkiewicz',
      respFirstName: 'Savannah',
      respLastName: 'VonRueden',
      sRef: '1160be3b-e7eb-4425-afc9-a8f42d0a000f',
    },
  ];
  readonly tableConfig: TableConfig = {
    idField: 'case_id',
    columnConfigs: [
      { header: 'Case reference', key: 'reference' },
      { header: 'Name', key: 'name' },
      { header: 'Created', key: 'created', type: 'date' },
    ],
  };
  readonly formatTableConfig: TableConfig = {
    idField: 'case_id',
    columnConfigs: [
      { header: 'Case created date', key: 'created', type: 'date' },
      { header: 'Case submitted time', key: 'submittedAt', type: 'dateAtTime' },
      { header: 'Case reference', key: 'reference' },
    ],
  };
  readonly toolkitTableConfig: TableConfig = {
    idField: 'caseRef',
    columnConfigs: [
      { header: 'Case created date', key: 'caseCreatedDate', type: 'date' },
      { header: 'Case due date', key: 'caseDueDate', type: 'date' },
      { header: 'Case reference', key: 'caseRef' },
      { header: 'Pet. First name', key: 'petFirstName' },
      { header: 'Pet. Last name', key: 'petLastName' },
      { header: 'Resp. First name', key: 'respFirstName' },
      { header: 'Resp. Last name', key: 'respLastName' },
      { header: 'Solicitor reference', key: 'sRef' },
    ],
  };
  page = 1;
  selected: CaseRow[] = [];
  secondarySelected: CaseRow[] = [];
  collisionSelected: CaseRow[] = [];
  toolkitSelected: ToolkitCaseRow[] = [this.toolkitCases[0]];
  readonly toolkitSelectionEvents: ReadonlyArray<ToolkitCaseRow>[] = [];
  emptySelected: CaseRow[] = [];
  emptySelectionEvents = 0;
  undefinedSelected: CaseRow[] = [];

  recordToolkitSelection(selection: ToolkitCaseRow[]): void {
    this.toolkitSelected = selection;
    this.toolkitSelectionEvents.push([...selection]);
  }

  get toolkitSelectionEvidence(): string {
    return JSON.stringify(this.toolkitSelectionEvents);
  }
}

@Component({
  selector: 'core-test-host',
  imports: [CaseListModule],
  template: `<main>
    <h1>Case lists with repeated selection scopes</h1>
    @for (position of positions; track position) {
      <ccd-case-list [caption]="position + ' default scope'" [cases]="cases" [tableConfig]="tableConfig"
        [selectionEnabled]="true"></ccd-case-list>
      <ccd-case-list [caption]="position + ' named scope'" [cases]="cases" [tableConfig]="tableConfig"
        idValue="shared" [selectionEnabled]="true"></ccd-case-list>
    }
  </main>`,
})
class RepeatedScopeCaseListGallery {
  readonly positions = ['First', 'Second'];
  readonly cases = [{ case_id: '1234567890123456', reference: '1234567890123456' }];
  readonly tableConfig: TableConfig = {
    idField: 'case_id',
    columnConfigs: [{ header: 'Case reference', key: 'reference' }],
  };
}

export function startCaseListGallery() {
  const gallery = new URLSearchParams(window.location.search).has('repeated-scopes')
    ? RepeatedScopeCaseListGallery
    : CaseListGallery;
  return bootstrapApplication(gallery, {
    providers: [
      provideRouter([{ path: 'case-list', component: gallery }]),
      importProvidersFrom(RpxTranslationModule.forRoot({
        baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false,
      })),
    ],
  });
}
