import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AbstractAppConfig,
  CaseNotifier,
  SessionStorageService
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  QueryCreateContext,
  QueryDetailsComponent,
  QueryItemResponseStatus,
  QueryListItem,
  QueryReadModule
} from '@hmcts/rpx-xui-core-lib/case/query-read';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';

export const registered = true;

type CaseViewValue = { case_type?: { jurisdiction?: { id?: string } } };
type MountOptions = {
  roles?: string[];
  query?: QueryListItem;
  queryResponseStatus?: string;
  qid?: string;
  jurisdiction?: string;
  enabledJurisdictions?: string[];
  caseView?: Subject<CaseViewValue> | BehaviorSubject<CaseViewValue>;
};

const child = (messageType: string, name: string, body: string): QueryListItem => Object.assign(new QueryListItem(), {
  id: `${messageType}-${name}`,
  messageType,
  name,
  body,
  createdOn: new Date('2026-11-10T12:00:00.000Z'),
  attachments: []
});

function queryWithChildren(children: QueryListItem[] = []): QueryListItem {
  return Object.assign(new QueryListItem(), {
    id: 'query-1',
    subject: 'A case query',
    name: 'Applicant Ada',
    body: 'Please review this item',
    attachments: [],
    isHearingRelated: 'No',
    createdOn: new Date('2026-11-09T12:00:00.000Z'),
    children
  });
}

const fixtures: ComponentFixture<QueryDetailsComponent>[] = [];

async function mount(options: MountOptions = {}): Promise<ComponentFixture<QueryDetailsComponent>> {
  const caseView = options.caseView ?? new BehaviorSubject<CaseViewValue>({
    case_type: { jurisdiction: { id: options.jurisdiction ?? 'CIVIL' } }
  });
  const translationService = {
    language: 'en',
    language$: new BehaviorSubject('en'),
    getTranslation$: (value: string) => of(value),
    getTranslationWithReplacements$: (value: string) => of(value),
    getTranslationWithYesOrNo$: (value: string) => of(value)
  } as unknown as RpxTranslationService;

  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [QueryReadModule],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { params: { qid: options.qid ?? 'query-1' } } } },
      { provide: SessionStorageService, useValue: { getItem: () => JSON.stringify({ roles: options.roles ?? ['caseworker'] }) } },
      { provide: AbstractAppConfig, useValue: { getEnableServiceSpecificMultiFollowups: () => options.enabledJurisdictions ?? [] } },
      { provide: CaseNotifier, useValue: { caseView } },
      { provide: RpxTranslationService, useValue: translationService }
    ]
  }).compileComponents();

  const fixture = TestBed.createComponent(QueryDetailsComponent);
  fixtures.push(fixture);
  fixture.componentRef.setInput('query', options.query ?? queryWithChildren());
  if (options.queryResponseStatus !== undefined) {
    fixture.componentRef.setInput('queryResponseStatus', options.queryResponseStatus);
  }
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

describe('Query details public composition', () => {
  afterEach(() => {
    for (const fixture of fixtures.splice(0)) {
      fixture.destroy();
      fixture.nativeElement.remove();
    }
    TestBed.resetTestingModule();
  });

  it('renders response rows for HMCTS and judiciary users, and omits the caseworker row for professional users', async () => {
    for (const [roles, shouldShowCaseworker] of [
      [['caseworker'], true],
      [['pui-case-manager'], false],
      [['civil-judge'], true]
    ] as const) {
      const fixture = await mount({
        roles: [...roles],
        query: queryWithChildren([child(QueryCreateContext.RESPOND, 'Caseworker Rowan', 'The response')])
      });
      const responseTable = (fixture.nativeElement as HTMLElement).querySelectorAll('.query-details-table')[1];
      expect(responseTable.textContent).toContain('The response');
      expect(responseTable.textContent?.includes('Caseworker name')).toBe(shouldShowCaseworker);
      expect(responseTable.textContent?.includes('Caseworker Rowan - HMCTS')).toBe(shouldShowCaseworker);
      fixture.destroy();
      fixtures.splice(fixtures.indexOf(fixture), 1);
    }
  });

  it('renders response and follow-up rows from their public message types', async () => {
    const fixture = await mount({
      query: queryWithChildren([
        child(QueryCreateContext.RESPOND, 'Caseworker Rowan', 'The response text'),
        child(QueryCreateContext.FOLLOWUP, 'Applicant Ada', 'The follow-up text')
      ])
    });
    const root = fixture.nativeElement as HTMLElement;
    const tables = Array.from(root.querySelectorAll<HTMLElement>('.query-details-table'));
    expect(tables.map(table => table.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      expect.stringContaining('Please review this item'),
      expect.stringContaining('The response text'),
      expect.stringContaining('The follow-up text')
    ]);
    expect(tables[1].textContent).toContain('Response detail');
    expect(tables[2].textContent).toContain('Query detail');
  });

  it('emits the response visibility decision for closed, awaiting and responded queries by user role', async () => {
    const scenarios = [
      { roles: ['caseworker'], status: QueryItemResponseStatus.CLOSED, result: true, emission: true },
      { roles: ['caseworker'], status: QueryItemResponseStatus.AWAITING, result: false, emission: false },
      { roles: ['caseworker'], status: QueryItemResponseStatus.RESPONDED, result: true, emission: true },
      { roles: ['pui-case-manager'], status: QueryItemResponseStatus.AWAITING, result: false, emission: true },
      { roles: ['pui-case-manager'], status: QueryItemResponseStatus.RESPONDED, result: false, emission: false },
      { roles: ['civil-judge'], status: QueryItemResponseStatus.AWAITING, result: false, emission: false }
    ];

    for (const scenario of scenarios) {
      const fixture = await mount({ roles: scenario.roles, queryResponseStatus: scenario.status });
      const emissions: boolean[] = [];
      fixture.componentInstance.hasResponded.subscribe(value => emissions.push(value));
      expect(fixture.componentInstance.hasRespondedToQuery()).toBe(scenario.result);
      expect(emissions).toEqual([scenario.emission]);
      fixture.destroy();
      fixtures.splice(fixtures.indexOf(fixture), 1);
    }
  });

  it('emits false and returns false when the last child is a response message', async () => {
    const fixture = await mount({
      roles: ['caseworker'],
      query: queryWithChildren([child(QueryCreateContext.RESPOND, 'Caseworker Rowan', 'A response')]),
      queryResponseStatus: QueryItemResponseStatus.AWAITING
    });
    const emissions: boolean[] = [];
    fixture.componentInstance.hasResponded.subscribe(value => emissions.push(value));

    expect(fixture.componentInstance.hasRespondedToQuery()).toBe(false);
    expect(emissions).toEqual([false]);
  });

  it('allows a final follow-up for configured jurisdictions and retains the awaiting decision elsewhere', async () => {
    const followUp = queryWithChildren([child(QueryCreateContext.FOLLOWUP, 'Applicant Ada', 'A follow-up')]);
    const configured = await mount({
      roles: ['pui-case-manager'],
      query: followUp,
      queryResponseStatus: QueryItemResponseStatus.AWAITING,
      jurisdiction: 'CIVIL',
      enabledJurisdictions: ['CIVIL']
    });
    expect(configured.componentInstance.currentJurisdictionId).toBe('CIVIL');
    expect(configured.componentInstance.isMultipleFollowUpEnabled).toBe(true);
    const configuredEmissions: boolean[] = [];
    configured.componentInstance.hasResponded.subscribe(value => configuredEmissions.push(value));
    expect(configured.componentInstance.hasRespondedToQuery()).toBe(false);
    expect(configuredEmissions).toEqual([false]);

    const unconfigured = await mount({
      roles: ['pui-case-manager'],
      query: followUp,
      queryResponseStatus: QueryItemResponseStatus.AWAITING,
      jurisdiction: 'IMMIGRATION',
      enabledJurisdictions: ['CIVIL']
    });
    expect(unconfigured.componentInstance.isMultipleFollowUpEnabled).toBe(false);
    const unconfiguredEmissions: boolean[] = [];
    unconfigured.componentInstance.hasResponded.subscribe(value => unconfiguredEmissions.push(value));
    expect(unconfigured.componentInstance.hasRespondedToQuery()).toBe(false);
    expect(unconfiguredEmissions).toEqual([true]);
  });

  it('shows the back link on a query detail route and hides it on response and follow-up routes', async () => {
    for (const [qid, expectedVisible] of [['query-1', true], ['3', false], ['4', false]] as const) {
      const fixture = await mount({ qid });
      const back = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button.govuk-js-link');
      expect(Boolean(back)).toBe(expectedVisible);
      if (back) {
        const backClicked: boolean[] = [];
        fixture.componentInstance.backClicked.subscribe(value => backClicked.push(value));
        back.click();
        expect(backClicked).toEqual([true]);
      }
      fixture.destroy();
      fixtures.splice(fixtures.indexOf(fixture), 1);
    }
  });

  it('stops applying case jurisdiction changes after the component is destroyed', async () => {
    const caseView = new Subject<CaseViewValue>();
    const fixture = await mount({
      caseView,
      enabledJurisdictions: ['CIVIL']
    });
    caseView.next({ case_type: { jurisdiction: { id: 'CIVIL' } } });
    expect(fixture.componentInstance.isMultipleFollowUpEnabled).toBe(true);
    fixture.destroy();
    caseView.next({ case_type: { jurisdiction: { id: 'IMMIGRATION' } } });
    expect(fixture.componentInstance.currentJurisdictionId).toBe('CIVIL');
  });
});
