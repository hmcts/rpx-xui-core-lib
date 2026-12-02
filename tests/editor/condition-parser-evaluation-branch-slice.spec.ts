import { conditionParser } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { describe, expect, it, vi } from 'vitest';

export const registered = true;

type ParserSyntaxError = Error & {
  location?: { source?: unknown; start?: { line: number; column: number } };
  format: (sources: Array<{ source: unknown; text: string }>) => string;
};

describe('Condition parser public entry and diagnostic contracts', () => {
  it('accepts the sole exported start rule and rejects unknown rules', () => {
    expect(conditionParser.parse('status="Open"', { startRule: 'Start' })).toEqual([
      { fieldReference: 'status', comparator: '=', value: 'Open' }
    ]);
    expect(() => conditionParser.parse('status="Open"', { startRule: 'Formula' })).toThrow(
      `Can't start parsing from rule "Formula".`
    );
  });

  it('retains punctuation in nested field references and CCD values', () => {
    expect(conditionParser.parse('party_2.contact-3.name="A_B.c* /& (x), y-2"', {})).toEqual([
      { fieldReference: 'party_2.contact-3.name', comparator: '=', value: 'A_B.c* /& (x), y-2' }
    ]);
  });

  it('formats a syntax error with the matching source text and mapped display offset', () => {
    const grammarSource = {
      toString: () => 'conditions.peg',
      offset: vi.fn(({ line, column, offset }: { line: number; column: number; offset: number }) => ({
        line: line + 10, column: column + 20, offset: offset + 30
      }))
    };
    let syntaxError: ParserSyntaxError;
    try {
      conditionParser.parse('status=', { grammarSource });
      throw new Error('Expected an incomplete expression to be rejected');
    } catch (error) {
      syntaxError = error as ParserSyntaxError;
    }

    expect(syntaxError.name).toBe('SyntaxError');
    expect(syntaxError.location).toMatchObject({ source: grammarSource, start: { line: 1, column: 8 } });
    expect(syntaxError.format([{ source: grammarSource, text: 'status=' }])).toContain('--> conditions.peg:11:28');
    expect(syntaxError.format([{ source: grammarSource, text: 'status=' }])).toContain('1 | status=');
    expect(grammarSource.offset).toHaveBeenCalled();
  });

  it('formats a syntax error location when its source text is unavailable', () => {
    let syntaxError: ParserSyntaxError;
    try {
      conditionParser.parse('status=', { grammarSource: 'conditions.peg' });
      throw new Error('Expected an incomplete expression to be rejected');
    } catch (error) {
      syntaxError = error as ParserSyntaxError;
    }

    expect(syntaxError.format([])).toContain('at conditions.peg:1:8');
  });
});
