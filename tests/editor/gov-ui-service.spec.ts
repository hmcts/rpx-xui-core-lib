import { afterEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { GovUiService } from '@hmcts/rpx-xui-core-lib/ui/form-group';

export const registered = true;

describe('CommonLib GovUiService compatibility token', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('retains its public zero-argument constructor and root injection identity', () => {
    expect(new GovUiService()).toBeInstanceOf(GovUiService);
    const service = TestBed.inject(GovUiService);
    expect(service).toBeInstanceOf(GovUiService);
    expect(TestBed.inject(GovUiService)).toBe(service);
  });
});
