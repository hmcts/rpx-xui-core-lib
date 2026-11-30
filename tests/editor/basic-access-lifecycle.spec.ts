import { describe, expect, it, vi } from 'vitest';
import { Subject } from 'rxjs';
import { CaseBasicAccessViewComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import type { CaseView } from '@hmcts/rpx-xui-core-lib/case/notifier';

function createHost(baseLocation?: string) {
  const response = new Subject<{ court_name?: string }[]>();
  const service = { getCourtOrHearingCentreName: vi.fn(() => response) };
  const router = { navigateByUrl: vi.fn() };
  const component = new CaseBasicAccessViewComponent(
    service as unknown as ConstructorParameters<typeof CaseBasicAccessViewComponent>[0],
    router as unknown as ConstructorParameters<typeof CaseBasicAccessViewComponent>[1]
  );
  component.caseDetails = { basicFields: { caseManagementLocation: { baseLocation } } } as unknown as CaseView;
  return { component, response, service, router };
}

describe('Basic-access viewer lookup lifecycle', () => {
  it('keeps the pending indicator until the real court-name lookup returns', () => {
    const { component, response, service } = createHost('court-101');
    component.ngOnInit();

    expect(service.getCourtOrHearingCentreName).toHaveBeenCalledExactlyOnceWith('court-101');
    expect(component.showSpinner).toBe(true);
    expect(component.courtOrHearingCentre).toBeNull();
    response.next([{ court_name: 'Example county court' }]);
    expect(component.courtOrHearingCentre).toBe('Example county court');
    expect(component.showSpinner).toBe(false);
    component.ngOnDestroy();
    expect(response.observed).toBe(false);
  });

  it('finishes an empty lookup without inventing a court name', () => {
    const { component, response } = createHost('court-101');
    component.ngOnInit();
    response.next([]);

    expect(component.courtOrHearingCentre).toBeNull();
    expect(component.showSpinner).toBe(false);
    component.ngOnDestroy();
  });

  it('clears the pending indicator after a failed court lookup without navigating', () => {
    const { component, response, router } = createHost('court-101');
    component.ngOnInit();
    expect(component.showSpinner).toBe(true);
    response.error(new Error('Court lookup unavailable'));

    expect(component.showSpinner).toBe(false);
    expect(component.courtOrHearingCentre).toBeNull();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(response.observed).toBe(false);
    component.ngOnDestroy();
  });

  it('releases a pending lookup on destroy so late results cannot update the viewer', () => {
    const { component, response } = createHost('court-101');
    component.ngOnInit();
    expect(response.observed).toBe(true);

    component.ngOnDestroy();
    expect(response.observed).toBe(false);
    response.next([{ court_name: 'Late court' }]);
    expect(component.courtOrHearingCentre).toBeNull();
  });

  it('does not request reference data when the case has no base location', () => {
    const { component, service } = createHost();
    component.ngOnInit();

    expect(service.getCourtOrHearingCentreName).not.toHaveBeenCalled();
    expect(component.courtOrHearingCentre).toBeNull();
    expect(() => component.ngOnDestroy()).not.toThrow();
  });

  it('returns to My work on cancellation without requesting case access', () => {
    const { component, service, router } = createHost();
    component.onCancel();

    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/work/my-work/list');
    expect(service.getCourtOrHearingCentreName).not.toHaveBeenCalled();
  });

  it('keeps challenged and specific access on their respective request routes', () => {
    const { component } = createHost();
    expect(component.getRequestUrl('CHALLENGED')).toBe('challenged-access-request');
    expect(component.getRequestUrl('SPECIFIC')).toBe('specific-access-request');
  });
});
