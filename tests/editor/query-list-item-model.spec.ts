import { describe, expect, it } from 'vitest';
import { QueryCreateContext, QueryItemResponseStatus, QueryListItem } from '@hmcts/rpx-xui-core-lib/case/query-read';

export const registered = true;

function message(name: string, date: string, values: Partial<QueryListItem> = {}): QueryListItem {
  return Object.assign(new QueryListItem(), { name, createdOn: new Date(date), ...values });
}

describe('Query list item migration contract', () => {
  it('resolves latest nested submission, last author and staff status', () => {
    const root = message('Root', '2026-01-01T00:00:00Z', {
      children: [
        message('Earlier', '2026-01-02T00:00:00Z'),
        message('Latest nested', '2026-01-04T00:00:00Z', { children: [
          message('Nested earlier', '2026-01-05T00:00:00Z'),
          message('Nested latest', '2026-01-06T00:00:00Z', { isHmctsStaff: ' Yes ' })
        ] })
      ]
    });

    expect(root.lastSubmittedMessage.name).toBe('Nested latest');
    expect(root.lastSubmittedBy).toBe('Latest nested');
    expect(root.isLastSubmittedByHmctsStaff).toBe(false);
    expect(QueryListItem.isHmctsStaffUser(root.children[1].children[1])).toBe(true);
  });

  it('recognises staff markers using the explicit value, message type, then legacy index', () => {
    expect(QueryListItem.isHmctsStaffUser({ isHmctsStaff: ' yes ', messageType: 'other' } as QueryListItem)).toBe(true);
    expect(QueryListItem.isHmctsStaffUser({ isHmctsStaff: 'No', messageType: QueryCreateContext.RESPOND } as QueryListItem)).toBe(false);
    expect(QueryListItem.isHmctsStaffUser({ messageType: QueryCreateContext.RESPOND } as QueryListItem)).toBe(true);
    expect(QueryListItem.isHmctsStaffUser({ messageIndexInParent: 2 } as QueryListItem)).toBe(true);
    expect(QueryListItem.isHmctsStaffUser({ messageIndexInParent: 1 } as QueryListItem)).toBe(false);
    expect(QueryListItem.isHmctsStaffUser({} as QueryListItem)).toBe(false);
  });

  it('uses legacy dates for a root with zero or one untyped child', () => {
    const root = message('Root', '2026-01-01T00:00:00Z');
    expect(root.lastSubmittedDate.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    root.children = [message('Child', '2026-01-02T00:00:00Z')];
    expect(root.lastSubmittedDate.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('uses the latest follow-up date and ignores a later response when a follow-up exists', () => {
    const root = message('Root', '2026-01-01T00:00:00Z', { children: [
      message('First response', '2026-01-02T00:00:00Z', { messageType: QueryCreateContext.RESPOND }),
      message('First follow-up', '2026-01-03T00:00:00Z', { messageType: QueryCreateContext.FOLLOWUP }),
      message('Second follow-up', '2026-01-04T00:00:00Z', { messageType: QueryCreateContext.FOLLOWUP }),
      message('Later response', '2026-01-05T00:00:00Z', { messageType: QueryCreateContext.RESPOND })
    ] });

    expect(root.lastSubmittedDate.toISOString()).toBe('2026-01-04T00:00:00.000Z');
    expect(root.lastResponseDate?.toISOString()).toBe('2026-01-04T00:00:00.000Z');
  });

  it('uses the final follow-up date when an earlier child is a response', () => {
    const response = message('Response', '2026-01-02T00:00:00Z', { messageType: QueryCreateContext.RESPOND });
    const followUp = message('Follow-up', '2026-01-03T00:00:00Z', { messageType: QueryCreateContext.FOLLOWUP });
    const root = message('Root', '2026-01-01T00:00:00Z', { children: [response, followUp] });

    expect(root.lastSubmittedDate).toEqual(followUp.createdOn);
  });

  it('uses the follow-up date among other typed children without a response', () => {
    const followUp = message('Follow-up', '2026-01-02T00:00:00Z', { messageType: QueryCreateContext.FOLLOWUP });
    const other1 = message('First other message', '2026-01-03T00:00:00Z', { messageType: 'OTHER' });
    const other2 = message('Second other message', '2026-01-04T00:00:00Z', { messageType: 'OTHER' });
    const root = message('Root', '2026-01-01T00:00:00Z', { children: [followUp, other1, other2] });

    expect(root.lastSubmittedDate).toEqual(followUp.createdOn);
  });

  it('falls back to the latest submission date in a response-only thread', () => {
    const first = message('First response', '2026-01-02T00:00:00Z', { messageType: QueryCreateContext.RESPOND });
    const latest = message('Latest response', '2026-01-03T00:00:00Z', { messageType: QueryCreateContext.RESPOND });
    const root = message('Root', '2026-01-01T00:00:00Z', { children: [first, latest] });

    expect(root.lastSubmittedDate).toEqual(latest.createdOn);
  });

  it('uses the final child date when all children are follow-ups', () => {
    const root = message('Root', '2026-01-01T00:00:00Z', { children: [
      message('First', '2026-01-02T00:00:00Z', { messageType: QueryCreateContext.FOLLOWUP }),
      message('Last', '2026-01-03T00:00:00Z', { messageType: QueryCreateContext.FOLLOWUP })
    ] });

    expect(root.lastSubmittedDate.toISOString()).toBe('2026-01-03T00:00:00.000Z');
    expect(root.lastResponseDate).toBeNull();
  });

  it.each([
    [2, 1],
    [3, 1]
  ])('uses legacy alternating child dates for %s untyped messages', (count) => {
    const children = Array.from({ length: count }, (_, index) => message(`Child ${index}`, `2026-01-0${index + 2}T00:00:00Z`));
    const root = message('Root', '2026-01-01T00:00:00Z', { children });
    expect(root.lastSubmittedDate).toEqual(children[count % 2 === 0 ? count - 1 : count - 2].createdOn);
  });

  it('uses the newest submitted date when no legacy follow-up rule applies', () => {
    const root = message('Root', '2026-01-01T00:00:00Z', { children: [
      message('First', '2026-01-02T00:00:00Z', { messageType: 'Other' }),
      message('Second', '2026-01-03T00:00:00Z', { messageType: 'Other' })
    ] });
    expect(root.lastSubmittedDate.toISOString()).toBe('2026-01-03T00:00:00.000Z');
  });

  it('returns response author and date according to the thread shape', () => {
    const empty = message('Root', '2026-01-01T00:00:00Z');
    expect(empty.lastResponseBy).toBe('');
    expect(empty.lastResponseDate).toBeNull();

    const single = message('Root', '2026-01-01T00:00:00Z', { children: [message('Reply', '2026-01-02T00:00:00Z')] });
    expect(single.lastResponseDate?.toISOString()).toBe('2026-01-02T00:00:00.000Z');

    const multiple = message('Root', '2026-01-01T00:00:00Z', { children: [
      message('Reply 1', '2026-01-02T00:00:00Z'), message('Reply 2', '2026-01-03T00:00:00Z'), message('Reply 3', '2026-01-04T00:00:00Z')
    ] });
    expect(multiple.lastResponseBy).toBe('Reply 3');
    expect(multiple.lastResponseDate?.toISOString()).toBe('2026-01-04T00:00:00.000Z');
  });

  it('derives closed, responded and awaiting states from the thread before legacy indexes', () => {
    const closed = message('Root', '2026-01-01T00:00:00Z', { children: [message('Child', '2026-01-02T00:00:00Z', { isClosed: 'Yes' })] });
    expect(closed.responseStatus).toBe(QueryItemResponseStatus.CLOSED);
    expect(message('Root', '2026-01-01T00:00:00Z', { children: [message('Reply', '2026-01-02T00:00:00Z', { messageType: QueryCreateContext.RESPOND })] }).responseStatus).toBe(QueryItemResponseStatus.RESPONDED);
    expect(message('Root', '2026-01-01T00:00:00Z', { children: [message('Follow-up', '2026-01-02T00:00:00Z', { messageType: QueryCreateContext.FOLLOWUP })] }).responseStatus).toBe(QueryItemResponseStatus.AWAITING);
    expect(message('Root', '2026-01-01T00:00:00Z', { messageIndexInParent: 0 }).responseStatus).toBe(QueryItemResponseStatus.RESPONDED);
    expect(message('Root', '2026-01-01T00:00:00Z', { messageIndexInParent: 1 }).responseStatus).toBe(QueryItemResponseStatus.AWAITING);
    expect(message('Root', '2026-01-01T00:00:00Z', { messageIndexInParent: null, children: [message('1', '2026-01-02T00:00:00Z')] }).responseStatus).toBe(QueryItemResponseStatus.RESPONDED);
    expect(message('Root', '2026-01-01T00:00:00Z', { messageIndexInParent: null, children: [message('1', '2026-01-02T00:00:00Z'), message('2', '2026-01-03T00:00:00Z')] }).responseStatus).toBe(QueryItemResponseStatus.AWAITING);
    expect(message('Root', '2026-01-01T00:00:00Z', { messageIndexInParent: null }).responseStatus).toBe(QueryItemResponseStatus.AWAITING);
  });

  it('propagates a deeply nested closed child and clears that state when reopened', () => {
    const grandchild = message('Grandchild', '2026-01-03T00:00:00Z', { isClosed: 'Yes' });
    const intermediate = message('Intermediate', '2026-01-02T00:00:00Z', { isClosed: 'No', children: [grandchild] });
    const root = message('Root', '2026-01-01T00:00:00Z', { isClosed: 'No', children: [intermediate] });

    expect(root.responseStatus).toBe(QueryItemResponseStatus.CLOSED);
    grandchild.isClosed = 'No';
    expect(root.responseStatus).not.toBe(QueryItemResponseStatus.CLOSED);
  });
});
