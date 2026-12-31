import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA, Pipe } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { Subject } from 'rxjs';
import { CaseBasicAccessViewComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseReferenceModule } from '@hmcts/rpx-xui-core-lib/case/reference';
import type { CaseView } from '@hmcts/rpx-xui-core-lib/case/notifier';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub {
  transform(value: string): string { return value; }
}

function createLookup() {
  const response = new Subject<{ court_name?: string }[]>();
  const service = { getCourtOrHearingCentreName: vi.fn(() => response) };
  const router = { navigateByUrl: vi.fn() };
  return { response, service, router };
}

function createHost(baseLocation?: string) {
  const { response, service, router } = createLookup();
  const component = new CaseBasicAccessViewComponent(
    service as unknown as ConstructorParameters<typeof CaseBasicAccessViewComponent>[0],
    router as unknown as ConstructorParameters<typeof CaseBasicAccessViewComponent>[1]
  );
  component.caseDetails = { basicFields: { caseManagementLocation: { baseLocation } } } as unknown as CaseView;
  return { component, response, service, router };
}

async function renderRestrictedCase() {
  const { response, service, router } = createLookup();
  await TestBed.configureTestingModule({
    imports: [CommonModule, CaseReferenceModule],
    declarations: [CaseBasicAccessViewComponent, TranslateStub],
    providers: [
      { provide: CasesService, useValue: service },
      { provide: Router, useValue: router }
    ],
    schemas: [NO_ERRORS_SCHEMA]
  }).compileComponents();

  const fixture = TestBed.createComponent(CaseBasicAccessViewComponent);
  fixture.componentRef.setInput('caseDetails', {
    case_id: '1234123412341234',
    basicFields: { caseManagementLocation: { baseLocation: 'court-101' } }
  });
  fixture.componentRef.setInput('accessType', 'CHALLENGED');
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;

  return { fixture, page, response, service, router };
}

describe('Basic-access viewer lookup lifecycle', () => {
  it('keeps the pending indicator until the real court-name lookup returns', async () => {
    const { fixture, page, response, service } = await renderRestrictedCase();
    const component = fixture.componentInstance;

    expect(service.getCourtOrHearingCentreName).toHaveBeenCalledExactlyOnceWith('court-101');
    expect(component.showSpinner).toBe(true);
    expect(component.courtOrHearingCentre).toBeNull();
    expect(page.querySelector('ccd-loading-spinner')).not.toBeNull();
    expect(page.textContent).not.toContain('Court or hearing centre');

    response.next([{ court_name: 'Example county court' }]);
    await fixture.whenStable();

    expect(component.courtOrHearingCentre).toBe('Example county court');
    expect(component.showSpinner).toBe(false);
    expect(page.querySelector('ccd-loading-spinner')).toBeNull();
    expect(page.textContent).toContain('Court or hearing centre');
    expect(page.textContent).toContain('Example County Court');
    fixture.destroy();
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

  it('clears the pending indicator after a failed court lookup without navigating', async () => {
    const { fixture, page, response, router } = await renderRestrictedCase();
    const component = fixture.componentInstance;

    expect(component.showSpinner).toBe(true);
    expect(page.querySelector('ccd-loading-spinner')).not.toBeNull();
    response.error(new Error('Court lookup unavailable'));
    await fixture.whenStable();

    expect(component.showSpinner).toBe(false);
    expect(component.courtOrHearingCentre).toBeNull();
    expect(page.querySelector('ccd-loading-spinner')).toBeNull();
    expect(page.textContent).not.toContain('Court or hearing centre');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(response.observed).toBe(false);
    fixture.destroy();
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
