import { describe, expect, it } from 'vitest';
import { replacePlaceholders, splitPhraseIntoComponents, splitWithLiterals } from '../../../../../projects/core-lib/i18n/lib/helpers/replace-placeholders/replace-placeholders.helper';

describe('replacePlaceholders', () => {
  it('replaces repeated known placeholders and preserves unknown placeholders', () => {
    expect(replacePlaceholders('%COUNT%/%COUNT%/%UNKNOWN%', { COUNT: '1234' })).toBe('1234/1234/%UNKNOWN%');
  });

  it('preserves an exactly spaced source phrase when the replacement map is empty', () => {
    expect(replacePlaceholders('Test  phrase', {})).toBe('Test  phrase');
  });

  it('preserves the whole phrase when the replacement map is empty', () => {
    expect(splitPhraseIntoComponents('  Hello world  ', {})).toEqual(['Hello world']);
    expect(splitPhraseIntoComponents('   ', {})).toEqual([]);
  });

  it('matches translatable placeholder keys literally', () => {
    expect(splitPhraseIntoComponents('Hello %A+B%', { 'A+B': 'person' })).toEqual(['Hello', ' ', 'person']);
    expect(splitPhraseIntoComponents('%A+B%/%AAAB%', { 'A+B': 'person' })).toEqual(['person', '/%AAAB%']);
  });

  it('treats replacement values as literal text without recursive substitution', () => {
    expect(replacePlaceholders('%A%/%A%', { A: '%A%' })).toBe('%A%/%A%');
    expect(replacePlaceholders('%A%', { A: '$&' })).toBe('$&');
    expect(replacePlaceholders('%A%/%A%', { A: '' })).toBe('/');
    expect(replacePlaceholders('A%VALUE%B', { VALUE: '' })).toBe('AB');
  });

  it('handles literal metacharacter keys, repeated values and empty literals', () => {
    expect(splitWithLiterals('%A+B%/%A+B%/%EMPTY%', {}, { 'A+B': ' x ', EMPTY: '' })).toEqual([
      { value: ' x ', literal: true }, { value: '/', literal: false },
      { value: ' x ', literal: true }, { value: '/', literal: false }, { value: '', literal: true }
    ]);
    expect(splitWithLiterals('%A%B%', { A: 'label' }, { 'A%B': 'literal' })).toEqual([{ value: 'literal', literal: true }]);
    expect(() => splitWithLiterals('%A%', { A: 'label' }, { A: 'secret' })).toThrow();
  });

  it('should replace placeholders with the correct values - example 1', () => {
    const input = 'Hello %FIELDNAME%';
    const replacements = { FIELDNAME: 'John' };
    const expected = 'Hello John';

    const actual = replacePlaceholders(input, replacements);

    expect(actual).toBe(expected);
  });

  it('should replace placeholders with the correct values - example 2', () => {
    const input = 'The data entered is not valid for %FIELDLABEL%. Link mark up characters are not allowed in this field';
    const replacements = { FIELDLABEL: 'TextField' };
    const expected = [
      'The data entered is not valid for',
      ' ',
      'TextField',
      '. Link mark up characters are not allowed in this field'
    ];

    const actual = splitPhraseIntoComponents(input, replacements);

    expect(actual).toEqual(expected);
  });

  it('should replace placeholders with the correct values - example 3', () => {
    const input = 'Case #%CASEREFERENCE% has been updated with event: %NAME%';
    const replacements = { CASEREFERENCE: '1708-4384-3055-7194', NAME: 'Deceased details' };
    const expected = [
      'Case #',
      '1708-4384-3055-7194',
      ' ',
      'has been updated with event:',
      ' ',
      'Deceased details'
    ];

    const actual = splitPhraseIntoComponents(input, replacements);
    expect(actual).toEqual(expected);
  });
});

describe('splitPhraseIntoComponents boundaries', () => {
  it('has no components for empty or whitespace-only input', () => {
    expect(splitPhraseIntoComponents('', { NAME: 'Alex' })).toEqual([]);
    expect(splitPhraseIntoComponents('   ', { NAME: 'Alex' })).toEqual([]);
  });

  it('trims replacement values and preserves punctuation and separator components', () => {
    expect(splitPhraseIntoComponents('  Hello %NAME%!  ', { NAME: ' Alex ' }))
      .toEqual(['Hello', ' ', 'Alex', '!']);
  });

  it('preserves an unknown placeholder as source text', () => {
    expect(splitPhraseIntoComponents('Hello %UNKNOWN%', { NAME: 'Alex' })).toEqual(['Hello %UNKNOWN%']);
  });

  it('omits empty and whitespace-only replacement values', () => {
    expect(splitPhraseIntoComponents('A%EMPTY%B%BLANK%C', { EMPTY: '', BLANK: '   ' })).toEqual(['A', 'B', 'C']);
  });

  it('keeps adjacent and repeated replacement components in source order', () => {
    expect(splitPhraseIntoComponents('%FIRST%%LAST%%FIRST%', { FIRST: 'Alex', LAST: 'Jones' }))
      .toEqual(['Alex', 'Jones', 'Alex']);
  });
});
