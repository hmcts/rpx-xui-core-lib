import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { CaseNotifier, CaseField, CasesService, CaseView, SessionStorageService, AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadQueryManagementFieldComponent, QueryListItem, QueryCreateContext, QueryReadModule } from '@hmcts/rpx-xui-core-lib/case/query-read';
import { PaletteContext } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { describe, expect, it, vi } from 'vitest';

type CaseDetails = {
  case_type?: { jurisdiction?: { id?: string } };
  tabs?: Array<{ fields?: CaseField[] }>;
};

type SetupOptions = {
  context?: PaletteContext;
  notifier?: CaseNotifier;
  routeTabs?: Array<{ fields: CaseField[] }>;
  caseDetails?: CaseDetails;
  enabledJurisdictions?: string[] | null;
};

function caseField(id: string, type: string, value?: unknown, display_context?: string): CaseField {
  return {
    id,
    field_type: { id, type },
    value,
    display_context
  } as CaseField;
}

function setup(options: SetupOptions = {}) {
  const caseView = new Subject<CaseDetails>();
  const caseDetails = options.caseDetails ?? { tabs: [] };
  const fetchAndRefresh = vi.fn(() => of(caseDetails));
  const notifier = { caseView, fetchAndRefresh } as unknown as CaseNotifier;
  const route = {
    snapshot: {
      params: { cid: 'case-123' },
      data: options.routeTabs === undefined ? {} : { case: { tabs: options.routeTabs } }
    }
  } as unknown as ActivatedRoute;
  const getItem = vi.fn(() => JSON.stringify({ roles: ['caseworker'] }));
  const sessionStorage = { getItem } as unknown as SessionStorageService;
  const config = {
    getEnableServiceSpecificMultiFollowups: () => options.enabledJurisdictions
  } as unknown as AbstractAppConfig;
  const component = new ReadQueryManagementFieldComponent(route, sessionStorage, options.notifier ?? notifier, config);
  component.caseField = caseField('QueryManagement', 'ComponentLauncher');
  component.context = options.context ?? PaletteContext.DEFAULT;
  return { component, caseView, fetchAndRefresh, getItem };
}

describe('ReadQueryManagementFieldComponent migrated contracts', () => {
  it('renders a query table when the case collection arrives after the field mounts', async () => {
    const launcher = caseField('QueryManagement', 'ComponentLauncher');
    const response = new Subject<CaseDetails>();
    const collection = {
      partyName: 'Applicant',
      roleOnCase: 'Claimant',
      caseMessages: [{
        id: 'query-1',
        value: {
          id: 'query-1', subject: 'Delayed query', name: 'Applicant', body: 'Question',
          isHearingRelated: 'No', createdOn: new Date('2026-01-07T10:00:00.000Z'), createdBy: 'user-1'
        }
      }]
    };

    await TestBed.configureTestingModule({
      imports: [QueryReadModule],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { params: { cid: 'case-123' }, data: { case: { tabs: [] } } } } },
        { provide: SessionStorageService, useValue: { getItem: (): null => null } },
        { provide: AbstractAppConfig, useValue: { getEnableServiceSpecificMultiFollowups: (): string[] => [] } },
        { provide: CaseNotifier, useValue: { caseView: of({}), fetchAndRefresh: () => response } },
        { provide: RpxTranslationService, useValue: {
          language: 'en', language$: new BehaviorSubject('en'),
          getTranslation$: (value: string) => of(value),
          getTranslationWithReplacements$: (value: string) => of(value)
        } }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(ReadQueryManagementFieldComponent);
    try {
      fixture.componentRef.setInput('caseField', launcher);
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('table')).toBeNull();

      response.next({ tabs: [{ fields: [launcher, caseField('CaseQueriesCollection', 'Complex', collection)] }] });
      await fixture.whenStable();

      const table = root.querySelector('table');
      expect(table?.caption?.textContent?.trim()).toBe('Applicant');
      expect(table?.tBodies[0]?.rows[0]?.cells[0]?.textContent?.trim()).toBe('Delayed query');
    } finally {
      fixture.destroy();
      response.complete();
      TestBed.resetTestingModule();
    }
  });

  it('loads the case query collection for the matching launcher and enables configured multi-followups', () => {
    const launcher = caseField('QueryManagement', 'ComponentLauncher');
    const collection = {
      partyName: 'Applicant',
      roleOnCase: 'Claimant',
      caseMessages: [{ id: 'message-1' }]
    };
    const { component, caseView, fetchAndRefresh } = setup({
      routeTabs: [{ fields: [launcher] }],
      caseDetails: {
        tabs: [{ fields: [launcher, caseField('CaseQueriesCollection', 'Complex', collection)] }]
      },
      enabledJurisdictions: ['CIVIL']
    });

    component.ngOnInit();
    caseView.next({ case_type: { jurisdiction: { id: 'CIVIL' } } });

    expect(fetchAndRefresh).toHaveBeenCalledWith('case-123');
    expect(component.caseQueriesCollections).toEqual([collection]);
    expect(component.currentJurisdictionId).toBe('CIVIL');
    expect(component.isMultipleFollowUpEnabled).toBe(true);
    component.ngOnDestroy();

    const otherLauncher = caseField('OtherLauncher', 'ComponentLauncher');
    const queries = caseField('CaseQueriesCollection', 'Complex', collection);
    const results = [[], [{ fields: [otherLauncher, queries] }]].map(tabs => {
      const refreshed = setup({ routeTabs: [{ fields: [launcher] }], caseDetails: { tabs } });
      refreshed.component.ngOnInit();
      refreshed.component.ngOnDestroy();
      return refreshed.component.caseQueriesCollections;
    });
    expect(results).toEqual([[], []]);
  });

  it('does not fetch outside the default context and treats missing jurisdiction configuration as disabled', () => {
    const { component, caseView, fetchAndRefresh } = setup({
      context: PaletteContext.TABLE_VIEW,
      enabledJurisdictions: null
    });

    component.ngOnInit();
    caseView.next({ case_type: { jurisdiction: { id: 'CIVIL' } } });

    expect(fetchAndRefresh).not.toHaveBeenCalled();
    expect(component.currentJurisdictionId).toBe('CIVIL');
    expect(component.isMultipleFollowUpEnabled).toBe(false);
    component.ngOnDestroy();
  });

  it('leaves collection data unset when the route has no case tabs and ignores notifier updates after destroy', () => {
    const { component, caseView, fetchAndRefresh } = setup({
      enabledJurisdictions: ['CIVIL']
    });

    component.ngOnInit();
    expect(fetchAndRefresh).toHaveBeenCalledWith('case-123');
    expect(component.caseQueriesCollections).toBeUndefined();
    caseView.next({ case_type: { jurisdiction: { id: 'CIVIL' } } });
    expect(component.currentJurisdictionId).toBe('CIVIL');

    component.ngOnDestroy();
    caseView.next({ case_type: { jurisdiction: { id: 'FAMILY' } } });
    expect(component.currentJurisdictionId).toBe('CIVIL');

    const pending = new Subject<CaseView>();
    const current = new Subject<CaseView>();
    const loader = { getCaseViewV2: (id: string) => id === 'case-123' ? pending : current };
    const notifier = new CaseNotifier(loader as unknown as CasesService);
    const tabs = [{ id: 'queries', label: 'Queries', fields: [caseField('QueryManagement', 'ComponentLauncher')] }];
    const oldReader = setup({ notifier, routeTabs: tabs }).component;
    oldReader.ngOnInit();
    expect(pending.observed).toBe(true);
    oldReader.ngOnDestroy();

    const announced: string[] = [];
    const subscription = notifier.caseView.subscribe(view => {
      if (view.case_id) announced.push(view.case_id);
    });
    notifier.fetchAndRefresh('case-456').subscribe();
    current.next(Object.assign(new CaseView(), { case_id: 'case-456', tabs }));
    current.complete();
    pending.next(Object.assign(new CaseView(), { case_id: 'case-123', tabs }));
    pending.complete();
    subscription.unsubscribe();
    expect(announced).toEqual(['case-456']);
    expect(notifier.cachedCaseView.case_id).toBe('case-456');
  });

  it('resolves the final child message type, toggles the selected query view and returns to its list', () => {
    const { component } = setup();
    const query = new QueryListItem();
    query.messageType = QueryCreateContext.RESPOND;
    query.children = [
      Object.assign(new QueryListItem(), { messageType: QueryCreateContext.RESPOND, isClosed: 'No' }),
      Object.assign(new QueryListItem(), { messageType: QueryCreateContext.FOLLOWUP, isClosed: 'Yes' })
    ];

    component.setQuery(query);

    expect(component.showQueryList).toBe(false);
    expect(component.query).toBe(query);
    expect(component.messageType).toBe(QueryCreateContext.FOLLOWUP);
    expect(component.isQueryClosed).toBe(true);
    expect(component.getMessageType({ messageType: 'legacy', children: [] })).toBe('legacy');
    expect(component.getMessageType({ messageType: 'legacy' })).toBe('legacy');
    expect(component.getMessageType(null)).toBeUndefined();
    expect(component.getMessageType(undefined)).toBeUndefined();
    expect(component.getMessageType({})).toBeUndefined();
    expect(component.getMessageType({ messageType: 'QUERY', children: [{ messageType: 'RESPOND' }, {}] })).toBeUndefined();

    component.backToQueryListPage();
    expect(component.showQueryList).toBe(true);
    expect(component.query).toBeNull();

    const allOpen = new QueryListItem();
    allOpen.children = [
      Object.assign(new QueryListItem(), { isClosed: 'No' }),
      Object.assign(new QueryListItem(), { isClosed: 'No' })
    ];
    component.setQuery(allOpen);
    expect(component.isQueryClosed).toBe(false);

    component.setQuery(query);
    expect(component.isQueryClosed).toBe(true);
    const childless = new QueryListItem();
    childless.children = [];
    component.setQuery(childless);
    expect(component.isQueryClosed).toBe(false);
  });

  it('classifies internal and judiciary roles from current session storage values', () => {
    const { component, getItem } = setup();

    expect(component.isInternalUser()).toBe(true);
    getItem.mockReturnValue(JSON.stringify({ roles: ['pui-case-manager'] }));
    expect(component.isInternalUser()).toBe(false);
    getItem.mockReturnValue(JSON.stringify({ roles: ['Civil-Judge'] }));
    expect(component.isInternalUser()).toBe(false);
    expect(component.isJudiciaryUser()).toBe(true);
    getItem.mockReturnValue(JSON.stringify({ roles: [] }));
    expect(component.isJudiciaryUser()).toBe(false);
  });
});
