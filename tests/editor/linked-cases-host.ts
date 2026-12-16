import { CommonModule } from '@angular/common';
import { Component, Pipe, PipeTransform, ViewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { ReadLinkedCasesFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/read-linked-cases-field.component';
import { LinkedCasesFromTableComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/linked-cases-table/linked-cases-from-table.component';
import { LinkedCasesToTableComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/linked-cases-table/linked-cases-to-table.component';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services';
import { CasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/cases.service';
import { CommonDataService } from '../../projects/core-lib/case/editor-source/lib/shared/services/common-data-service/common-data-service';
import { BeforeYouStartComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/before-you-start/before-you-start.component';
import { NoLinkedCasesComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/no-linked-cases/no-linked-cases.component';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';
import { UnLinkCasesComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/unlink-cases/unlink-cases.component';
import { CaseReferenceModule } from '@hmcts/rpx-xui-core-lib/case/reference';

@Component({
  selector: 'test-unlink-journey-host',
  template: '<ccd-unlink-cases #journey (linkedCasesStateEmitter)="event = $event"></ccd-unlink-cases><button type="button" (click)="journey.next()">Continue unlinking</button>',
  standalone: false
})
class UnlinkJourneyHost {
  @ViewChild(UnLinkCasesComponent) journey!: UnLinkCasesComponent;
  event: unknown = null;
}

@Pipe({ name: 'ccdCaseReference', standalone: false })
class CaseReferenceStub implements PipeTransform {
  transform(value: string): string { return value; }
}

@Pipe({ name: 'ccdLinkCasesReasonValue', standalone: false })
class LinkReasonStub implements PipeTransform {
  transform(value: unknown): string { return String(value); }
}

@Pipe({ name: 'ccdLinkCasesFromReasonValue', standalone: false })
class LinkFromReasonStub implements PipeTransform {
  transform(value: unknown): string { return String(value); }
}

let fixture: ReturnType<typeof TestBed.createComponent<ReadLinkedCasesFieldComponent>>;
let navigation: unknown[][] = [];
let linkedCaseRequests = { to: 0, from: 0, refreshes: 0 };
let backNavigationFixture: ComponentFixture<BeforeYouStartComponent> | ComponentFixture<NoLinkedCasesComponent>;
let backNavigation: unknown[][] = [];
let unlinkJourneyFixture: ComponentFixture<UnlinkJourneyHost>;
let unlinkJourneyService: {
  linkedCases: Array<{ caseReference: string; caseName?: string; unlink?: boolean }>;
  casesToUnlink: string[];
  getCaseName: (response: { case_id: string }) => string;
};

export async function createLinkedCasesHost(scenario: 'to' | 'from' | 'both' | 'success' | 'success-many' | 'empty') {
  TestBed.resetTestingModule();
  navigation = [];
  linkedCaseRequests = { to: 0, from: 0, refreshes: 0 };
  const linkedCaseValues = scenario === 'success-many' ? [
    { id: 'CASE-456', value: { CaseReference: 'CASE-456', ReasonForLink: [] as unknown[] } },
    { id: 'CASE-457', value: { CaseReference: 'CASE-457', ReasonForLink: [] as unknown[] } }
  ] : scenario === 'empty' ? [] : [
    { id: 'CASE-456', value: { CaseReference: 'CASE-456', ReasonForLink: [] as unknown[] } }
  ];
  const caseField = {
    id: 'caseLinks',
    value: linkedCaseValues
  };
  const caseDetails = {
    case_id: 'CASE-123',
    case_type: { id: 'civil', name: 'civil', description: 'Civil', jurisdiction: { id: 'family', description: 'Family' } },
    state: { name: 'Open', description: 'Open' },
    tabs: [{ fields: [caseField] }]
  };
  const refreshRequests = new Subject<void>();
  const linkedCases = {
    caseDetails: { case_type: 'civil', case_id: 'CASE-123' },
    serverJurisdictionError: scenario === 'both',
    isServerReasonCodeError: false,
    refreshRequests: refreshRequests.asObservable(),
    requestRefresh: () => { linkedCaseRequests.refreshes += 1; refreshRequests.next(); },
    mapLookupIDToValueFromJurisdictions: (_field: string, value: string) => value,
    getCaseName: (caseView: { case_id: string }) => scenario === 'success-many'
      ? caseView.case_id === 'CASE-456' ? 'First linked case' : 'Second linked case'
      : 'Linked case'
  };
  const casesService = {
    getCaseViewV2: (caseReference: string) => {
      linkedCaseRequests.to += 1;
      return scenario === 'to' || scenario === 'both'
        ? throwError(() => new Error('linked-to unavailable'))
        : of({
          case_id: caseReference,
          case_type: { id: 'civil', name: 'civil', description: 'Civil', jurisdiction: { id: 'family', description: 'Family' } },
          state: { name: 'Open', description: 'Open' }
        });
    },
    getLinkedCases: () => {
      linkedCaseRequests.from += 1;
      return scenario === 'from' || scenario === 'both'
        ? throwError(() => new Error('linked-from unavailable'))
        : of({ linkedCases: scenario === 'success' ? [{
          ccdCaseType: 'civil', state: 'Open', ccdJurisdiction: 'family',
          caseNameHmctsInternal: 'Incoming linked case', caseReference: 'CASE-789'
        }] : scenario === 'success-many' ? [
          { ccdCaseType: 'civil', state: 'Open', ccdJurisdiction: 'family', caseNameHmctsInternal: 'First incoming linked case', caseReference: 'CASE-789' },
          { ccdCaseType: 'civil', state: 'Open', ccdJurisdiction: 'family', caseNameHmctsInternal: 'Second incoming linked case', caseReference: 'CASE-790' }
        ] : [] });
    }
  };

  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [
      ReadLinkedCasesFieldComponent,
      LinkedCasesToTableComponent,
      LinkedCasesFromTableComponent,
      CaseReferenceStub,
      LinkReasonStub,
      LinkFromReasonStub
    ],
    providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { data: { case: caseDetails } } } },
      { provide: Router, useValue: { navigate: (commands: unknown[], extras: unknown) => { navigation.push([commands, extras]); return Promise.resolve(true); } } },
      { provide: LinkedCasesService, useValue: linkedCases },
      { provide: CasesService, useValue: casesService },
      { provide: AbstractAppConfig, useValue: { getRDCommonDataApiUrl: () => '/refdata' } },
      { provide: CommonDataService, useValue: {
        getRefData: () => scenario === 'both'
          ? throwError(() => new Error('reason codes unavailable'))
          : of({ list_of_values: [] })
      } }
    ]
  }).compileComponents();

  fixture = TestBed.createComponent(ReadLinkedCasesFieldComponent);
  fixture.nativeElement.setAttribute('data-testid', 'linked-cases-reader');
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
}

export function readLinkedCasesState() {
  const root = fixture.nativeElement as HTMLElement;
  const sections = Array.from(root.firstElementChild?.children ?? []) as HTMLElement[];
  const error = 'Some case information is not available at the moment';
  const combinedError = 'There has been a system error and your request could not be processed.';
  const toSection = sections.find(section => section.querySelector('ccd-linked-cases-to-table'));
  const fromSection = sections.find(section => section.querySelector('ccd-linked-cases-from-table'));
  return {
    retryLinks: Array.from(root.querySelectorAll<HTMLAnchorElement>('a.govuk-link'), link => link.textContent.trim()),
    toFailure: toSection?.textContent.includes(error),
    fromFailure: fromSection?.textContent.includes(error),
    combinedFailures: sections.filter(section => section.textContent.includes(combinedError)).length,
    navigation,
    requests: { ...linkedCaseRequests },
    toRows: root.querySelector('table[aria-label="table to display cases linked TO"] tbody')?.textContent.trim(),
    fromRows: root.querySelector('table[aria-label="table to display cases linked from"] tbody')?.textContent.trim()
  };
}

export function reloadLinkedCases() {
  (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a.govuk-link')?.click();
  return navigation;
}

export async function createLinkedCasesBackHost(target: 'before-you-start' | 'before-you-start-link-guidance' | 'before-you-start-manage-guidance' | 'no-linked-cases') {
  TestBed.resetTestingModule();
  backNavigation = [];
  const linkedCases = {
    caseDetails: {
      case_id: 'CASE-123',
      case_type: { id: 'civil', name: 'civil', description: 'Civil', jurisdiction: { id: 'family', description: 'Family' } }
    },
    caseId: 'CASE-123',
    isLinkedCasesEventTrigger: target === 'before-you-start-link-guidance',
    serverLinkedApiError: target === 'before-you-start-link-guidance' || target === 'before-you-start-manage-guidance'
      ? null : { id: 'linked-cases-error', message: 'Linked cases are unavailable' },
    caseFieldValue: [] as unknown[],
    initialCaseLinks: [] as unknown[],
    casesToUnlink: [] as unknown[],
    linkedCases: [] as unknown[],
    hasContinuedFromStart: false
  };

  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [BeforeYouStartComponent, NoLinkedCasesComponent],
    providers: [
      { provide: Router, useValue: { navigate: (commands: unknown[], extras: unknown) => { backNavigation.push([commands, extras]); return Promise.resolve(true); } } },
      { provide: LinkedCasesService, useValue: linkedCases },
      MultipageComponentStateService
    ]
  }).compileComponents();

  if (target === 'before-you-start' || target === 'before-you-start-link-guidance' || target === 'before-you-start-manage-guidance') {
    backNavigationFixture = TestBed.createComponent(BeforeYouStartComponent);
  } else {
    backNavigationFixture = TestBed.createComponent(NoLinkedCasesComponent);
  }
  document.body.appendChild(backNavigationFixture.nativeElement);
  backNavigationFixture.detectChanges();
}

export function readLinkedCasesBackNavigation() {
  return backNavigation;
}

export async function createUnlinkJourneyHost() {
  TestBed.resetTestingModule();
  unlinkJourneyService = {
    linkedCases: [{ caseReference: '1111222233334444' }, { caseReference: '5555666677778888' }],
    casesToUnlink: [],
    getCaseName: (response) => response.case_id.startsWith('1') ? 'First case' : 'Second case'
  };

  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, CaseReferenceModule],
    declarations: [UnlinkJourneyHost, UnLinkCasesComponent],
    providers: [
      { provide: CasesService, useValue: { getCaseViewV2: (ref: string) => of({ case_id: ref }) } },
      { provide: LinkedCasesService, useValue: unlinkJourneyService },
      MultipageComponentStateService
    ]
  }).compileComponents();

  unlinkJourneyFixture = TestBed.createComponent(UnlinkJourneyHost);
  document.body.appendChild(unlinkJourneyFixture.nativeElement);
  unlinkJourneyFixture.detectChanges();
}

export function readUnlinkJourneyState() {
  return {
    event: unlinkJourneyFixture.componentInstance.event,
    selected: unlinkJourneyService.casesToUnlink,
    cases: unlinkJourneyService.linkedCases,
    error: (unlinkJourneyFixture.nativeElement as HTMLElement).querySelector('#unlink-cases-error')?.textContent.trim() ?? null
  };
}
