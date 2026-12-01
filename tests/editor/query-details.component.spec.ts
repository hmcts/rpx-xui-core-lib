import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { QueryDetailsComponent } from '../../projects/core-lib/case/query-read/lib/query-management/components/query-details/query-details.component';
import { QueryItemResponseStatus } from '../../projects/core-lib/case/query-read/lib/query-management/enums/query-item-response-status.enum';
import { QueryCreateContext } from '../../projects/core-lib/case/query-read/lib/query-management/models/query-create-context.enum';

export const registered = true;

function createDetails(options: { qid?: string; roles?: string[]; multiFollowups?: string[] } = {}) {
  const caseView = new Subject<unknown>();
  const route = { snapshot: { params: { qid: options.qid } } };
  const storage = {
    getItem: (key: string) => key === 'userDetails' ? JSON.stringify({ roles: options.roles ?? [] }) : null
  };
  const config = { getEnableServiceSpecificMultiFollowups: () => options.multiFollowups };
  const component = new QueryDetailsComponent(
    storage as never,
    route as never,
    {} as never,
    config as never,
    { caseView } as never
  );
  return { component, caseView, route };
}

describe('Query details migration contract', () => {
  it('emits back navigation and resolves internal, judiciary and staff-message identity', () => {
    const { component } = createDetails({ roles: ['caseworker-example'] });
    const back = vi.fn();
    component.backClicked.subscribe(back);

    component.onBack();

    expect(back).toHaveBeenCalledWith(true);
    expect(component.isInternalUser()).toBe(true);
    expect(component.isJudiciaryUser()).toBe(false);
    expect(component.isHmctsStaffUser({ messageType: QueryCreateContext.RESPOND } as never)).toBe(true);

    const judiciary = createDetails({ roles: ['senior-judge'] }).component;
    expect(judiciary.isInternalUser()).toBe(false);
    expect(judiciary.isJudiciaryUser()).toBe(true);
  });

  it('loads service-specific follow-up configuration and updates it for the active case jurisdiction', () => {
    const { component, caseView } = createDetails({ multiFollowups: ['DIVORCE'] });
    component.query = { messageType: QueryCreateContext.FOLLOWUP } as never;
    component.queryResponseStatus = QueryItemResponseStatus.AWAITING;
    const responded = vi.fn();
    component.hasResponded.subscribe(responded);

    component.ngOnInit();
    expect(component.enableServiceSpecificMultiFollowups).toEqual(['DIVORCE']);
    caseView.next({ case_type: { jurisdiction: { id: 'DIVORCE' } } });
    expect(component.currentJurisdictionId).toBe('DIVORCE');
    expect(component.isMultipleFollowUpEnabled).toBe(true);
    expect(responded).toHaveBeenLastCalledWith(false);

    caseView.next({ case_type: { jurisdiction: { id: 'CIVIL' } } });
    expect(component.isMultipleFollowUpEnabled).toBe(false);
    component.ngOnDestroy();
    caseView.next({ case_type: { jurisdiction: { id: 'FAMILY' } } });
    expect(component.currentJurisdictionId).toBe('CIVIL');
  });

  it('uses an empty service-specific configuration and ignores case views without a jurisdiction', () => {
    const { component, caseView } = createDetails();
    component.ngOnInit();

    expect(component.enableServiceSpecificMultiFollowups).toEqual([]);
    caseView.next({ case_type: {} });
    expect(component.currentJurisdictionId).toBeUndefined();
    expect(component.isMultipleFollowUpEnabled).toBe(false);
    component.ngOnDestroy();
  });

  it.each(['3', '4'])('hides the current query link for route query id %s', (qid) => {
    const { component } = createDetails({ qid });
    component.ngOnChanges();
    expect(component.showItem).toBe(false);
  });

  it('keeps the query link visible for other route ids', () => {
    const { component } = createDetails({ qid: '2' });
    component.ngOnChanges();
    expect(component.showItem).toBe(true);
  });

  it('marks a closed thread as responded without evaluating the remaining response rules', () => {
    const { component } = createDetails();
    component.queryResponseStatus = QueryItemResponseStatus.CLOSED;
    const responded = vi.fn();
    component.hasResponded.subscribe(responded);

    expect(component.hasRespondedToQuery()).toBe(true);
    expect(responded).toHaveBeenCalledWith(true);
  });

  it('does not mark a follow-up as answered when multi-follow-ups are enabled', () => {
    const { component } = createDetails();
    component.query = { messageType: QueryCreateContext.FOLLOWUP } as never;
    component.isMultipleFollowUpEnabled = true;
    component.queryResponseStatus = QueryItemResponseStatus.AWAITING;
    const responded = vi.fn();
    component.hasResponded.subscribe(responded);

    expect(component.hasRespondedToQuery()).toBe(false);
    expect(responded).toHaveBeenCalledWith(false);
  });

  it('does not mark a response child as answered', () => {
    const { component } = createDetails();
    component.query = { children: [{ messageType: QueryCreateContext.RESPOND }] } as never;
    component.queryResponseStatus = QueryItemResponseStatus.RESPONDED;

    expect(component.hasRespondedToQuery()).toBe(false);
  });

  it.each([
    { user: 'internal', roles: ['caseworker-example'] },
    { user: 'judiciary', roles: ['judge'] }
  ])('keeps an awaiting query answerable to the $user user', ({ roles }) => {
    const { component } = createDetails({ roles });
    component.queryResponseStatus = QueryItemResponseStatus.AWAITING;

    expect(component.hasRespondedToQuery()).toBe(false);
  });

  it('marks a non-awaiting query as responded for internal users', () => {
    const { component } = createDetails({ roles: ['caseworker-example'] });
    component.queryResponseStatus = QueryItemResponseStatus.RESPONDED;

    expect(component.hasRespondedToQuery()).toBe(true);
  });

  it('hides an awaiting query from external users while retaining the legacy responded event', () => {
    const { component } = createDetails({ roles: ['pui-case-manager'] });
    component.queryResponseStatus = undefined;
    const responded = vi.fn();
    component.hasResponded.subscribe(responded);

    expect(component.hasRespondedToQuery()).toBe(false);
    expect(responded).toHaveBeenCalledWith(true);
  });

  it('reports an external user response without claiming the query is closed', () => {
    const { component } = createDetails({ roles: ['pui-case-manager'] });
    component.queryResponseStatus = QueryItemResponseStatus.RESPONDED;
    const responded = vi.fn();
    component.hasResponded.subscribe(responded);

    expect(component.hasRespondedToQuery()).toBe(false);
    expect(responded).toHaveBeenCalledWith(false);
  });
});
