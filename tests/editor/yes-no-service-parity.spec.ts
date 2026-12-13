import { describe, expect, it } from 'vitest';
import { YesNoService } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

describe('YesNo service migration contracts', () => {
  const service = new YesNoService();

  it('returns Yes for true', () => expect(service.format(true)).toBe('Yes'));
  it('returns Yes for the Yes string', () => expect(service.format('Yes')).toBe('Yes'));
  it('returns Yes for the lowercase yes string', () => expect(service.format('yes')).toBe('Yes'));
  it('returns Yes for the uppercase YES string', () => expect(service.format('YES')).toBe('Yes'));
  it('returns Yes for mixed-case yeS', () => expect(service.format('yeS')).toBe('Yes'));
  it('returns Yes for the y string', () => expect(service.format('y')).toBe('Yes'));
  it('returns Yes for the uppercase Y string', () => expect(service.format('Y')).toBe('Yes'));
  it('returns No for false', () => expect(service.format(false)).toBe('No'));
  it('returns No for the No string', () => expect(service.format('No')).toBe('No'));
  it('returns No for the lowercase no string', () => expect(service.format('no')).toBe('No'));
  it('returns No for the uppercase NO string', () => expect(service.format('NO')).toBe('No'));
  it('returns No for the n string', () => expect(service.format('n')).toBe('No'));
  it('returns No for the uppercase N string', () => expect(service.format('N')).toBe('No'));
  it('returns null for undefined', () => expect(service.format(undefined)).toBeNull());
  it('returns null for null', () => expect(service.format(null)).toBeNull());
  it('returns null for unsupported values', () => {
    expect(service.format('plop')).toBeNull();
    expect(service.format('yesno')).toBeNull();
    expect(service.format('nop')).toBeNull();
  });
});
