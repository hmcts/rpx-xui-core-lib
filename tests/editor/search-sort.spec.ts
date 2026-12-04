import { describe, expect, it } from 'vitest';
import { SearchResultViewItemComparatorFactory } from '../../projects/core-lib/case/editor-source/lib/shared/services/search-result/sorting/search-result-view-item-comparator-factory';

export const registered = true;

describe('Search sorting migration contract', () => {
  it('compares numbers, text and multiselect values with existing null handling', () => {
    const factory = new SearchResultViewItemComparatorFactory();
    type Column = Parameters<typeof factory.createSearchResultViewItemComparator>[0];
    type Comparator = ReturnType<typeof factory.createSearchResultViewItemComparator>;
    type Item = Parameters<Comparator['compare']>[0];
    const compare = (type: string, a: unknown, b: unknown) => {
      const column = { case_field_id: 'field', case_field_type: { type } } as unknown as Column;
      const left = { case_fields: { field: a } } as unknown as Item;
      const right = { case_fields: { field: b } } as unknown as Item;
      return factory.createSearchResultViewItemComparator(column).compare(left, right);
    };
    expect(compare('Number', 10, 2)).toBeGreaterThan(0);
    expect(compare('Number', null, 2)).toBeLessThan(0);
    expect(compare('Text', 'ALPHA', 'alpha')).toBe(0);
    expect(compare('MultiSelectList', ['B'], ['a'])).toBeGreaterThan(0);

    const missingValues: (null | undefined)[] = [null, undefined];
    for (const type of ['Number', 'MoneyGBP']) {
      expect(compare(type, 10, 2), type).toBe(8);
      expect(compare(type, 2, 10), type).toBe(-8);
      for (const empty of missingValues) {
        expect(compare(type, empty, 0), type).toBe(0);
        expect(compare(type, empty, 2), type).toBe(-2);
        expect(compare(type, 2, empty), type).toBe(2);
      }
    }
    for (const type of ['Text', 'TextArea', 'RichTextArea', 'Email', 'Date', 'DateTime', 'Label',
      'Postcode', 'YesOrNo', 'PhoneUK', 'FixedList']) {
      expect(compare(type, 'ALPHA', 'alpha'), type).toBe(0);
      expect(compare(type, 'alpha', 'Beta'), type).toBe(-1);
      expect(compare(type, 'Beta', 'alpha'), type).toBe(1);
      for (const empty of missingValues) {
        expect(compare(type, empty, ''), type).toBe(0);
        expect(compare(type, empty, 'alpha'), type).toBe(-1);
        expect(compare(type, 'alpha', empty), type).toBe(1);
      }
    }
    for (const [type, earlier, later] of [
      ['Date', '2025-12-31', '2026-01-01'],
      ['DateTime', '2026-01-01T09:00:00', '2026-01-01T10:00:00'],
      ['Email', 'alex@example.test', 'Beth@example.test'],
      ['Postcode', 'AA1 1AA', 'ZZ1 1ZZ'],
      ['YesOrNo', 'No', 'Yes'],
      ['PhoneUK', '01000000000', '02000000000'],
      ['FixedList', 'First option', 'Second option']
    ]) {
      expect(compare(type, earlier, later), type).toBe(-1);
      expect(compare(type, later, earlier), type).toBe(1);
    }
    expect(compare('MultiSelectList', ['ALPHA', 'BETA'], ['alpha', 'beta'])).toBe(0);
    expect(compare('MultiSelectList', ['alpha', 'beta'], ['alpha', 'gamma'])).toBe(-1);
    const emptyLists: (string[] | null | undefined)[] = [null, undefined, []];
    for (const empty of emptyLists) {
      expect(compare('MultiSelectList', empty, [])).toBe(0);
      expect(compare('MultiSelectList', empty, ['alpha'])).toBe(-1);
      expect(compare('MultiSelectList', ['alpha'], empty)).toBe(1);
    }
    for (const type of ['Complex', 'Collection', 'Unknown']) {
      expect(factory.createSearchResultViewItemComparator({
        case_field_id: 'field', case_field_type: { type }
      } as unknown as Column), type).toBeUndefined();
    }
  });
});
