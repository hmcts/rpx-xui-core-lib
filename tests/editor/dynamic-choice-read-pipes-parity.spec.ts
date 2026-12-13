import { DynamicListPipe, DynamicRadioListPipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { expect, it } from 'vitest';

export const registered = true;

const ITEMS = [
  { code: 'M', label: 'Male', order: 1 },
  { code: 'F', label: 'Female', order: 2 },
  { code: 'O', label: 'Other', order: 3 }
];

it('DynamicListPipe read parity returns matching list item labels', () => {
  const pipe = new DynamicListPipe();
  expect(pipe.transform('F', ITEMS)).toBe('Female');
  expect(pipe.transform('M', ITEMS)).toBe('Male');
  expect(pipe.transform('O', ITEMS)).toBe('Other');
});

it('DynamicListPipe read parity returns empty for unknown code', () => {
  expect(new DynamicListPipe().transform('X', ITEMS)).toBe('');
});

it('DynamicListPipe read parity returns empty for undefined', () => {
  expect(new DynamicListPipe().transform(undefined as unknown as string, ITEMS)).toBe('');
});

it('DynamicListPipe read parity returns empty for null', () => {
  expect(new DynamicListPipe().transform(null as unknown as string, ITEMS)).toBe('');
});

it('DynamicRadioListPipe read parity returns matching list item labels', () => {
  const pipe = new DynamicRadioListPipe();
  expect(pipe.transform('F', ITEMS)).toBe('Female');
  expect(pipe.transform('M', ITEMS)).toBe('Male');
  expect(pipe.transform('O', ITEMS)).toBe('Other');
});

it('DynamicRadioListPipe read parity returns empty for unknown code', () => {
  expect(new DynamicRadioListPipe().transform('X', ITEMS)).toBe('');
});

it('DynamicRadioListPipe read parity returns empty for undefined', () => {
  expect(new DynamicRadioListPipe().transform(undefined, ITEMS)).toBe('');
});

it('DynamicRadioListPipe read parity returns empty for null', () => {
  expect(new DynamicRadioListPipe().transform(null, ITEMS)).toBe('');
});
