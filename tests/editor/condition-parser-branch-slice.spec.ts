import { conditionParser } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { describe, expect, it } from 'vitest';
import { ConditionParser } from '../../projects/core-lib/case/editor-source/lib/shared/directives/conditional-show/services/condition-parser.service';

export const registered = true;

function syntaxErrorFor(condition: string): unknown {
  try {
    ConditionParser.parse(condition);
  } catch (error) {
    return error;
  }
  throw new Error(`Expected an invalid show condition: ${condition}`);
}

describe('Condition grammar migration contracts', () => {
  it('evaluates a grouped condition with tab separators and a numeric inequality', () => {
    const condition = ConditionParser.parse('(status\t=\t"Open" AND\tcount!=24)\tOR\tstatus="Ready"');

    expect(ConditionParser.evaluate({ status: 'Open', count: 23 }, condition)).toBe(true);
    expect(ConditionParser.evaluate({ status: 'Open', count: 24 }, condition)).toBe(false);
    expect(ConditionParser.evaluate({ status: 'Ready', count: 24 }, condition)).toBe(true);
    expect(ConditionParser.evaluate({ status: 'Closed', count: 23 }, condition)).toBe(false);
  });

  it('preserves bracketed metadata and slash-separated quoted values in the exported parser', () => {
    const condition = conditionParser.parse('[STATE]="Review/Corrections"', undefined);

    expect(condition).toEqual([{ fieldReference: '[STATE]', comparator: '=', value: 'Review/Corrections' }]);
    expect(ConditionParser.evaluate({ '[STATE]': 'Review/Corrections' }, condition)).toBe(true);
    expect(ConditionParser.evaluate({ '[STATE]': 'Review' }, condition)).toBe(false);
  });

  it('reports where metadata references are empty or missing a closing bracket', () => {
    expect(syntaxErrorFor('[]="Open"')).toMatchObject({
      name: 'SyntaxError',
      found: ']',
      location: { start: { offset: 1, line: 1, column: 2 } }
    });
    expect(syntaxErrorFor('[STATE="Open"')).toMatchObject({
      name: 'SyntaxError',
      found: '=',
      location: { start: { offset: 6, line: 1, column: 7 } }
    });
  });

  it('rejects an empty group and a dangling join with their own error positions', () => {
    expect(syntaxErrorFor('( )')).toMatchObject({
      name: 'SyntaxError',
      found: ')',
      location: { start: { offset: 2, line: 1, column: 3 } }
    });
    const danglingJoin = 'status="Open" AND';
    expect(syntaxErrorFor(danglingJoin)).toMatchObject({
      name: 'SyntaxError',
      found: null,
      location: { start: { offset: danglingJoin.length, line: 1, column: danglingJoin.length + 1 } }
    });
  });

  it('rejects a line break after a complete term and locates the unexpected character', () => {
    const term = 'status="Open"';

    expect(syntaxErrorFor(`${term}\nAND count=24`)).toMatchObject({
      name: 'SyntaxError',
      found: '\n',
      location: {
        start: { offset: term.length, line: 1, column: term.length + 1 },
        end: { offset: term.length + 1, line: 2, column: 1 }
      }
    });
  });
});
