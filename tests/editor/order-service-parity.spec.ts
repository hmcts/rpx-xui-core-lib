import { describe, expect, it } from 'vitest';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { OrderService } from '../../projects/core-lib/case/notifier/lib/shared/services/order/order.service';
import type { Orderable } from '../../projects/core-lib/case/notifier/lib/shared/domain/order/orderable.model';

type OrderedField = Orderable & { id: string };

function caseField(id: string, order?: number): CaseField {
  const field = new CaseField();
  field.id = id;
  field.order = order;
  return field;
}

export const registered = true;

describe('Toolkit OrderService parity', () => {
  const service = new OrderService();

  it('compares ordered values in ascending order and supports the reverse comparator direction', () => {
    const first: OrderedField = { id: 'first', order: 1 };
    const second: OrderedField = { id: 'second', order: 2 };

    expect(service.sortAsc(first, second)).toBeLessThan(0);
    expect(service.sortAsc(second, first)).toBeGreaterThan(0);
  });

  it('treats equal order values as equal and preserves their input order when sorted', () => {
    const fields: OrderedField[] = [
      { id: 'equal-first', order: 3 },
      { id: 'lower', order: 1 },
      { id: 'equal-second', order: 3 }
    ];

    expect(service.sortAsc(fields[0], fields[2])).toBe(0);
    expect(service.sort(fields).map((field) => field.id)).toEqual(['lower', 'equal-first', 'equal-second']);

    const unassigned: OrderedField[] = [{ id: 'unassigned-first' }, { id: 'unassigned-second' }];
    expect(service.sortAsc(unassigned[0], unassigned[1])).toBe(0);
    expect(service.sort(unassigned).map((field) => field.id)).toEqual(['unassigned-first', 'unassigned-second']);
  });

  it('places missing order after assigned values while preserving zero as a valid order', () => {
    const missing: OrderedField = { id: 'missing' };
    const zero: OrderedField = { id: 'zero', order: 0 };
    const assigned: OrderedField = { id: 'assigned', order: 1 };

    expect(service.sortAsc(missing, assigned)).toBeGreaterThan(0);
    expect(service.sortAsc(assigned, missing)).toBeLessThan(0);
    expect(service.sortAsc(zero, assigned)).toBeLessThan(0);
    expect(service.sort([missing, assigned, zero]).map((item) => item.id)).toEqual(['zero', 'assigned', 'missing']);
  });

  it('returns sorted output without mutating the original input array', () => {
    const original: OrderedField[] = [
      { id: 'last', order: 4 },
      { id: 'first', order: 0 },
      { id: 'unassigned' },
      { id: 'middle', order: 2 }
    ];
    const originalOrder = [...original];

    const sorted = service.sort(original);

    expect(sorted).not.toBe(original);
    expect(sorted.map((field) => field.id)).toEqual(['first', 'middle', 'last', 'unassigned']);
    expect(original).toEqual(originalOrder);
  });

  it('orders case fields by order and keeps missing-order fields last in their original order', () => {
    const fields: CaseField[] = [
      caseField('missing-first'),
      caseField('second', 2),
      caseField('missing-second'),
      caseField('first', 1)
    ];

    expect(service.sort(fields).map((field) => field.id)).toEqual([
      'first', 'second', 'missing-first', 'missing-second'
    ]);
    expect(fields.map((field) => field.id)).toEqual([
      'missing-first', 'second', 'missing-second', 'first'
    ]);

    const alreadyOrdered = [caseField('first', 1), caseField('second', 2)];
    expect(service.sort(alreadyOrdered).map((field) => field.id)).toEqual(['first', 'second']);
  });
});
