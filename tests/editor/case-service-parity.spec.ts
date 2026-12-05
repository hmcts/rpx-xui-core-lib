import { HttpHeaders } from '@angular/common/http';
import { ActivatedRouteSnapshot, convertToParamMap } from '@angular/router';
import { CaseField, CaseTab, CaseViewEvent } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { EventStatusService, EventTriggerResolver, Profile, ProfileNotifier } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
// CaseHistoryService is internal. These direct service cases prove source parity;
// public component/packed journeys retain responsibility for installed integration.
import { CaseHistoryService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-history/services/case-history.service';
import { CaseHistory, CaseHistoryCaseType } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-history/domain/case-history.model';

type HistoryDependencies = ConstructorParameters<typeof CaseHistoryService>;

function historyService(response: object) {
  const get = vi.fn(() => of(response));
  const getCaseHistoryUrl = vi.fn(() => '/synthetic/cases/123/events/7');
  const service = new CaseHistoryService(
    { get } as unknown as HistoryDependencies[0],
    { setError: vi.fn() } as unknown as HistoryDependencies[1],
    { getCaseHistoryUrl } as unknown as HistoryDependencies[2]
  );
  return { service, get, getCaseHistoryUrl };
}

describe('Case service original assertion parity', () => {
  it('requests case history from its configured endpoint with event-view media headers', async () => {
    const { service, get, getCaseHistoryUrl } = historyService({ case_id: '123' });
    await firstValueFrom(service.get('123', '7'));
    expect(getCaseHistoryUrl).toHaveBeenCalledExactlyOnceWith('123', '7');
    expect(get).toHaveBeenCalledOnce();
    const [url, options] = get.mock.calls[0] as unknown as [string, { headers: HttpHeaders; observe: string }];
    expect(url).toBe('/synthetic/cases/123/events/7');
    expect(options.observe).toBe('body');
    expect(options.headers.get('experimental')).toBe('true');
    expect(options.headers.get('Accept')).toBe('application/vnd.uk.gov.hmcts.ccd-data-store-api.ui-event-view.v2+json;charset=UTF-8');
    expect(options.headers.get('Content-Type')).toBe('application/json');
  });

  it('hydrates returned case history without losing nested event and tab values', async () => {
    const payload = {
      case_id: '123',
      caseType: { id: 'CASE', name: 'Synthetic case', jurisdiction: { id: 'TEST', name: 'Test jurisdiction' } },
      tabs: [{ id: 'details', label: 'Details', order: 2, fields: [] as CaseField[] }],
      event: { id: 7, event_id: 'update', event_name: 'Updated', summary: 'Synthetic summary' }
    };
    const { service } = historyService(payload);
    const history = await firstValueFrom<CaseHistory>(service.get('123', '7'));
    expect(history).toBeInstanceOf(CaseHistory);
    expect(history).not.toBe(payload);
    expect(history.caseType).toBeInstanceOf(CaseHistoryCaseType);
    expect(history.tabs[0]).toBeInstanceOf(CaseTab);
    expect(history.event).toBeInstanceOf(CaseViewEvent);
    expect(history).toEqual(payload);
  });

  it('classifies both incomplete event statuses while rejecting complete and unknown statuses', () => {
    for (const status of ['INCOMPLETE_CALLBACK', 'INCOMPLETE_DELETE_DRAFT']) {
      expect(EventStatusService.isIncomplete(status), status).toBe(true);
    }
    for (const status of [null, undefined, '', 'Something else', 'CALLBACK_COMPLETED', 'DELETE_DRAFT_COMPLETED']) {
      expect(EventStatusService.isIncomplete(status), String(status)).toBe(false);
    }
  });

  it('rejects an event trigger when profile loading fails without announcing or caching an incomplete result', async () => {
    type Dependencies = ConstructorParameters<typeof EventTriggerResolver>;
    const failure = new Error('Synthetic profile unavailable');
    const profile = new Profile();
    const getProfile = vi.fn().mockReturnValueOnce(throwError(() => failure)).mockReturnValue(of(profile));
    const trigger = { id: 'update', case_id: '123' };
    const getEventTrigger = vi.fn(() => of(trigger));
    const notifier = new ProfileNotifier();
    const announceProfile = vi.spyOn(notifier, 'announceProfile');
    const resolver = new EventTriggerResolver(
      { getEventTrigger } as unknown as Dependencies[0],
      { error: vi.fn(), setPreserveAlerts: vi.fn() } as unknown as Dependencies[1],
      { get: getProfile } as unknown as Dependencies[2], notifier,
      { url: '/cases/case-details/TEST/CASE/123', navigate: vi.fn() } as unknown as Dependencies[4],
      {} as Dependencies[5], { announceError: vi.fn() } as unknown as Dependencies[6],
      {} as Dependencies[7], { getItem: vi.fn() } as unknown as Dependencies[8]
    );
    const route = {
      parent: { paramMap: convertToParamMap({ jurisdiction: 'TEST', caseType: 'CASE', cid: '123' }) },
      params: { cid: '123', eid: 'update' }, paramMap: convertToParamMap({ cid: '123', eid: 'update' }),
      queryParams: {}, queryParamMap: convertToParamMap({}), firstChild: { url: [{ path: 'details' }] }
    } as unknown as ActivatedRouteSnapshot;

    await expect(resolver.resolve(route)).rejects.toBe(failure);
    expect(announceProfile).not.toHaveBeenCalled();
    await expect(resolver.resolve(route)).resolves.toBe(trigger);
    expect(getProfile).toHaveBeenCalledTimes(2);
    expect(getEventTrigger).toHaveBeenCalledTimes(2);
    expect(announceProfile).toHaveBeenCalledExactlyOnceWith(profile);
  });
});
