import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Params, provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ConvertHrefToRouterService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/convert-href-to-router.service';

export const registered = true;

describe('Editor link navigation', () => {
  it('preserves the legacy no-query navigation argument', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockReturnValue(Promise.resolve(true));
    new ConvertHrefToRouterService(router).callAngularRouter('/cases');
    expect(navigate).toHaveBeenCalledWith(['/cases'], { queryParams: '' as unknown as Params });
    // Angular normalizes the old empty-string fallback and null to the same URL.
    const oldTree = router.createUrlTree(['/cases'], { queryParams: '' as unknown as Params });
    const newTree = router.createUrlTree(['/cases'], { queryParams: null });
    expect(router.serializeUrl(newTree)).toBe(router.serializeUrl(oldTree));
  });

  it('preserves parsed query parameters', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockReturnValue(Promise.resolve(true));
    new ConvertHrefToRouterService(router).callAngularRouter('/cases?state=open&page=2');
    expect(navigate).toHaveBeenCalledWith(['/cases'], { queryParams: { state: 'open', page: '2' } });
  });

  it('publishes updated markdown link content through the observable', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const service = new ConvertHrefToRouterService(TestBed.inject(Router));
    service.updateHrefLink('/cases/123/trigger/addCaseNote');

    await expect(firstValueFrom(service.getHrefMarkdownLinkContent())).resolves.toBe('/cases/123/trigger/addCaseNote');
  });

  it('parses a single query parameter', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockReturnValue(Promise.resolve(true));
    new ConvertHrefToRouterService(router).callAngularRouter('/cases?caseId=123');

    expect(navigate).toHaveBeenCalledWith(['/cases'], { queryParams: { caseId: '123' } });
  });

  it('treats an empty query delimiter as no query parameters', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockReturnValue(Promise.resolve(true));
    new ConvertHrefToRouterService(router).callAngularRouter('/cases?&');

    expect(navigate).toHaveBeenCalledWith(['/cases'], { queryParams: '' as unknown as Params });
  });
});
