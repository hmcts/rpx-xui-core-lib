import { describe, expect, it, vi } from 'vitest';
import { Subject } from 'rxjs';
import { CaseTimelineComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseNotifier } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { CaseView } from '@hmcts/rpx-xui-core-lib/case/notifier';

function createTimeline() {
  const response = new Subject<CaseView>();
  const service = { getCaseViewV2: vi.fn(() => response) };
  const notifier = new CaseNotifier(service as unknown as ConstructorParameters<typeof CaseNotifier>[0]);
  vi.spyOn(notifier, 'announceCase');
  const alerts = { error: vi.fn() };
  const component = new CaseTimelineComponent(
    notifier as unknown as ConstructorParameters<typeof CaseTimelineComponent>[0],
    service as unknown as ConstructorParameters<typeof CaseTimelineComponent>[1],
    alerts as unknown as ConstructorParameters<typeof CaseTimelineComponent>[2]
  );
  component.case = '1234567890123456';
  return { component, response, notifier, service, alerts };
}

describe('Case timeline loading contract', () => {
  it('loads the requested case and announces its complete view without replacing event identities', () => {
    const { component, response, service, notifier, alerts } = createTimeline();
    const events = [{ id: 'event-101', summary: 'First event' }, { id: 'event-102', summary: 'Second event' }];
    const view = { case_id: '1234567890123456', events } as unknown as CaseView;
    const notified: CaseView[] = [];
    const subscription = notifier.caseView.subscribe(value => notified.push(value));
    component.ngOnInit();
    expect(service.getCaseViewV2).toHaveBeenCalledExactlyOnceWith('1234567890123456');
    expect(component.isDataLoaded()).toBe(false);
    expect(notifier.announceCase).not.toHaveBeenCalled();

    response.next(view);
    response.complete();
    expect(component.isDataLoaded()).toBe(true);
    expect(component.events).toBe(events);
    expect(notifier.announceCase).toHaveBeenCalledExactlyOnceWith(view);
    expect(alerts.error).not.toHaveBeenCalled();
    expect(notified.at(-1)).toBe(view);
    subscription.unsubscribe();
  });

  it('treats an empty event list as loaded rather than leaving the timeline pending', () => {
    const { component, response, notifier } = createTimeline();
    const view = { events: [] } as unknown as CaseView;
    component.ngOnInit();
    response.next(view);
    response.complete();

    expect(component.isDataLoaded()).toBe(true);
    expect(component.events).toEqual([]);
    expect(notifier.announceCase).toHaveBeenCalledExactlyOnceWith(view);
  });

  it('reports a failed case fetch without announcing an incomplete view', async () => {
    const { component, response, notifier, alerts } = createTimeline();
    const retained = { case_id: 'retained-case', events: [] } as unknown as CaseView;
    notifier.announceCase(retained);
    vi.mocked(notifier.announceCase).mockClear();
    const notified: CaseView[] = [];
    const subscription = notifier.caseView.subscribe(value => notified.push(value));
    component.ngOnInit();
    response.error({ message: 'Case history unavailable' });

    await vi.waitFor(() => expect(alerts.error).toHaveBeenCalledExactlyOnceWith({ phrase: 'Case history unavailable' }));
    expect(component.isDataLoaded()).toBe(false);
    expect(component.events).toBeUndefined();
    expect(notifier.announceCase).not.toHaveBeenCalled();
    expect(response.observed).toBe(false);
    expect(notified).toEqual([retained]);
    subscription.unsubscribe();
  });
});
