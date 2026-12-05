import { describe, expect, it, vi } from 'vitest';
import { QueryConfirmationComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/query-confirmation/query-confirmation.component';
import { QueryCreateContext } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/models/query-create-context.enum';

export const registered = true;

function createConfirmation(params: Record<string, string> = {}) {
  const warnings: unknown[][] = [];
  const routeParams = { ...params };
  const component = new QueryConfirmationComponent(
    { snapshot: { params: routeParams } } as never,
    {} as never
  );
  Object.assign(component, { logger: { warn: (...args: unknown[]) => warnings.push(args) } });
  return { component, warnings, routeParams };
}

describe('Query confirmation migration contract', () => {
  it('initializes case identity and resolves staff status from judiciary or internal-user access', () => {
    const { component } = createConfirmation({ cid: 'case-1', jurisdiction: 'J', caseType: 'T' });
    vi.spyOn(component, 'isJudiciaryUser').mockReturnValue(true);
    vi.spyOn(component, 'isInternalUser').mockReturnValue(false);

    component.ngOnInit();

    expect(component.caseId).toBe('case-1');
    expect(component.jurisdiction).toBe('J');
    expect(component.caseType).toBe('T');
    expect(component.isHmctsStaff).toBe('Yes');
  });

  it('does not construct a query list when the event response is missing', () => {
    const { component, warnings } = createConfirmation({ dataid: 'message-1' });
    component.queryCreateContext = QueryCreateContext.FOLLOWUP;

    component.resolveHmctsStaffRaisedQuery();

    expect(component.queryListData).toBeUndefined();
    expect(component.isHmctsStaffRaisedQuery).toBeUndefined();
    expect(warnings).toEqual([['No event response data available.']]);
  });

  it('resolves follow-up ownership by the selected message and returns null for unknown messages', () => {
    const { component, routeParams } = createConfirmation({ dataid: 'follow-up' });
    component.queryCreateContext = QueryCreateContext.FOLLOWUP;
    component.eventResponseData = {
      partyName: 'Party', roleOnCase: 'Role', caseMessages: [
        { value: { id: 'follow-up', isHmctsStaff: 'Yes' } },
        { value: { id: 'other', isHmctsStaff: 'No' } }
      ]
    } as never;

    component.resolveHmctsStaffRaisedQuery();
    expect(component.isHmctsStaffRaisedQuery).toBe('Yes');

    routeParams.dataid = 'missing';
    component.resolveHmctsStaffRaisedQuery();
    expect(component.isHmctsStaffRaisedQuery).toBeNull();
  });

  it('resolves response ownership through its parent and warns when no child matches', () => {
    const { component, warnings, routeParams } = createConfirmation({ dataid: 'parent-1' });
    component.queryCreateContext = QueryCreateContext.RESPOND;
    component.eventResponseData = {
      partyName: 'Party', roleOnCase: 'Role', caseMessages: [
        { value: { id: 'parent-1', isHmctsStaff: 'No' } },
        { value: { id: 'child-1', parentId: 'parent-1' } }
      ]
    } as never;

    component.resolveHmctsStaffRaisedQuery();
    expect(component.isHmctsStaffRaisedQuery).toBe('No');

    routeParams.dataid = 'missing';
    component.resolveHmctsStaffRaisedQuery();
    expect(warnings).toEqual([['No matching child found for messageId.', { messageId: 'missing' }]]);
  });
});
