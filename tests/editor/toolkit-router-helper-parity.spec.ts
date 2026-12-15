import { describe, expect, it } from 'vitest';
import type { ActivatedRouteSnapshot } from '@angular/router';
import { RouterHelperService } from '@hmcts/rpx-xui-core-lib/case/editor-source';

export const registered = true;

describe('Toolkit RouterHelperService parity', () => {
  it('returns URL path segments from the route root in order', () => {
    const route = {
      pathFromRoot: [
        { url: [{ path: 'http://some.path' }] },
        { url: [{ path: 'http://some.other.path' }] }
      ]
    } as unknown as ActivatedRouteSnapshot;

    const result = new RouterHelperService().getUrlSegmentsFromRoot(route);

    expect(result).toEqual(['http://some.path', 'http://some.other.path']);
  });
});
