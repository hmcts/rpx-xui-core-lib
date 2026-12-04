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
    expect(values).toEqual(['beta', 'alpha', 'Zeta']);
    expect(ConditionParser.evaluate({ choices: values }, ConditionParser.parse('choices CONTAINS \"beta,Zeta\"'))).toBe(true);
    expect(ConditionParser.evaluate({ choices: values }, ConditionParser.parse('choices CONTAINS \"beta,missing\"'))).toBe(false);
    expect(values).toEqual(['beta', 'alpha', 'Zeta']);

    const legacyValues: unknown[] = [undefined, 'zebra'];
    expect(ConditionParser.evaluate(
      { choices: legacyValues },
      ConditionParser.parse('choices=",zebra"')
    )).toBe(false);
    expect(legacyValues).toEqual([undefined, 'zebra']);
  });

  it('matches a trailing wildcard only at the start of a text value', () => {
    const condition = ConditionParser.parse('description="Ready*"');

    expect(ConditionParser.evaluate({ description: 'Ready for review' }, condition)).toBe(true);
    expect(ConditionParser.evaluate({ description: 'Nearly Ready' }, condition)).toBe(false);
    expect(ConditionParser.evaluate({ description: '' }, condition)).toBe(false);
  });

  it('distinguishes a bare wildcard from a text prefix for numeric fields', () => {
    const fields = { count: 24 };

    expect(ConditionParser.evaluate(fields, ConditionParser.parse('count="*"'))).toBe(true);
    expect(ConditionParser.evaluate(fields, ConditionParser.parse('count="2*"'))).toBe(false);
  });

  it('matches a negated wildcard only when the field is blank or missing', () => {
    const condition = ConditionParser.parse('description!="*"');

    expect(ConditionParser.evaluate({}, condition)).toBe(true);
    expect(ConditionParser.evaluate({ description: '' }, condition)).toBe(true);
    expect(ConditionParser.evaluate({ description: '  ' }, condition)).toBe(true);
    expect(ConditionParser.evaluate({ description: ' Ready for review ' }, condition)).toBe(false);
  });

  it('detects different multi-select values regardless of selection order', () => {
    const condition = ConditionParser.parse('choices!="alpha,beta"');

    expect(ConditionParser.evaluate({ choices: ['beta', 'alpha'] }, condition)).toBe(false);
    expect(ConditionParser.evaluate({ choices: ['alpha', 'gamma'] }, condition)).toBe(true);
    expect(ConditionParser.evaluate({}, condition)).toBe(true);
  });

  it('matches only the addressed nested collection row and leaves missing rows unmatched', () => {
    const condition = ConditionParser.parse('parties.contacts.method="Email"');
    const fields = {
      parties: [
        { id: 'party-a', value: { contacts: [{ id: 'contact-a', value: { method: 'Phone' } }] } },
        { id: 'party-b', value: { contacts: [{ id: 'contact-b', value: { method: 'Email' } }] } }
      ]
    };

    expect(ConditionParser.evaluate(fields, condition, 'parties_1_contacts_0_method')).toBe(true);
    expect(ConditionParser.evaluate(fields, condition, 'parties_0_contacts_0_method')).toBe(false);
    expect(ConditionParser.evaluate(fields, condition, 'parties_1_contacts_1_method')).toBe(false);
    expect(ConditionParser.evaluate(fields, condition, 'parties_2_contacts_0_method')).toBe(false);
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
