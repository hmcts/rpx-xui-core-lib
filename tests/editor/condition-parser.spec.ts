import { describe, expect, it } from 'vitest';
import parser from '../../projects/core-lib/case/editor-source/lib/shared/directives/conditional-show/services/condition.peg';
import { conditionParser } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ConditionParser } from '../../projects/core-lib/case/editor-source/lib/shared/directives/conditional-show/services/condition-parser.service';

export const registered = true;

describe('Condition parser migration contract', () => {
  it('preserves the parser default export across entry points', () => {
    expect(parser).toBe(conditionParser);
    expect(parser.parse('parent.child=\"yes\"', {})).toBeDefined();
  });
  it('evaluates nested fields and missing values', () => {
    const condition = ConditionParser.parse('parent.child="yes"');
    expect(ConditionParser.evaluate({ parent: { child: 'yes' } }, condition)).toBe(true);
    expect(ConditionParser.evaluate({ parent: { child: 'no' } }, condition)).toBe(false);
    expect(ConditionParser.evaluate({}, condition)).toBe(false);
  });

  it('evaluates collection paths and dynamic lists', () => {
    const condition = ConditionParser.parse('items.choice="A"');
    const fields = { items: [{ value: { choice: { value: { code: 'A' }, list_items: [] as unknown[] } } }, { value: { choice: { value: { code: 'B' }, list_items: [] as unknown[] } } }] };
    expect(ConditionParser.evaluate(fields, condition, 'items_0')).toBe(true);
    expect(ConditionParser.evaluate(fields, condition, 'items_1')).toBe(false);
  });
  it('matches multi-select values using the existing code-unit ordering', () => {
    const values = ['beta', 'alpha', 'Zeta'];
    const condition = ConditionParser.parse('choices="beta,alpha,Zeta"');
    expect(ConditionParser.evaluate({ choices: values }, condition)).toBe(true);
    expect(values).toEqual(['Zeta', 'alpha', 'beta']);
    expect(ConditionParser.evaluate({ choices: values }, ConditionParser.parse('choices CONTAINS \"beta,Zeta\"'))).toBe(true);
    expect(ConditionParser.evaluate({ choices: values }, ConditionParser.parse('choices CONTAINS \"beta,missing\"'))).toBe(false);
  });

  it('parses quoted and numeric values with equals and not-equals operators', () => {
    expect(ConditionParser.parse('status = "Ready for review"')).toEqual([
      { fieldReference: 'status', comparator: '=', value: 'Ready for review' }
    ]);
    expect(ConditionParser.parse('count!=24')).toEqual([
      { fieldReference: 'count', comparator: '!=', value: 24 }
    ]);
  });

  it('parses contains values and bracketed metadata field references', () => {
    expect(ConditionParser.parse('[case.name]CONTAINS"A&B (rear), unit-4"')).toEqual([
      { fieldReference: '[case.name]', comparator: 'CONTAINS', value: 'A&B (rear), unit-4' }
    ]);
    expect(ConditionParser.parse('service-code = "A-1"')).toEqual([
      { fieldReference: 'service-code', comparator: '=', value: 'A-1' }
    ]);
  });

  it('preserves nested grouping and AND/OR joins when parsing a formula', () => {
    const expression = '(first="yes" AND second=2) OR third!="no"';
    expect(ConditionParser.parse(expression)).toEqual([
      [
        { fieldReference: 'first', comparator: '=', value: 'yes' },
        'AND',
        { fieldReference: 'second', comparator: '=', value: 2 }
      ],
      'OR',
      { fieldReference: 'third', comparator: '!=', value: 'no' }
    ]);
  });

  it('evaluates nested AND and OR groups against the current field values', () => {
    const condition = ConditionParser.parse('(first="yes" AND second="yes") OR third="yes"');
    expect(ConditionParser.evaluate({ first: 'yes', second: 'yes', third: 'no' }, condition)).toBe(true);
    expect(ConditionParser.evaluate({ first: 'yes', second: 'no', third: 'yes' }, condition)).toBe(true);
    expect(ConditionParser.evaluate({ first: 'no', second: 'no', third: 'no' }, condition)).toBe(false);
  });

  it('returns parser syntax errors for incomplete and malformed conditions', () => {
    for (const expression of ['field =', '(field="active"', 'field === "active"']) {
      expect(() => ConditionParser.parse(expression), expression).toThrow();
    }
  });

});
