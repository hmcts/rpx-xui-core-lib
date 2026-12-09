import { NgZone } from '@angular/core';
import { defer, firstValueFrom, Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Activity, ActivityPollingService, ActivityService } from '@hmcts/rpx-xui-core-lib/case/activity';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';
import { AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';

export const registered = true;

function createService({ interval = 5000, retries = 0 } = {}) {
  const backend = {
    isEnabled: true,
    getActivities: vi.fn<(...caseIds: string[]) => Observable<Activity[]>>(),
    postActivity: vi.fn<(_caseId: string, _activityType: string) => Observable<Activity[]>>()
  };
  const zone = {
    run: vi.fn((callback: () => void) => callback()),
    runOutsideAngular: vi.fn((callback: () => void) => callback())
  };
  const config = {
    getActivityNexPollRequestMs: () => interval,
    getActivityRetry: () => retries,
    getActivityBatchCollectionDelayMs: () => 60_000,
    getActivityMaxRequestPerBatch: () => 25
  };
  const service = new ActivityPollingService(
    backend as never,
    zone as unknown as NgZone,
    config as unknown as AbstractAppConfig
  );
  backend.getActivities.mockReturnValue(of([]));
  backend.postActivity.mockReturnValue(of([]));
  return { service, backend, zone };
}

describe('Activity polling request contract', () => {
  afterEach(() => vi.restoreAllMocks());

  it('ignores response entries outside the current case batch', () => {
    const response = new Subject<Activity[]>();
    const { service, backend } = createService();
    backend.getActivities.mockReturnValue(response);
    const received: Activity[] = [];
    const subscription = service.subscribeToActivity('case-1', activity => received.push(activity));

    try {
      service.flushRequests();
      const inBatch = Object.assign(new Activity(), { caseId: 'case-1' });
      const outsideBatch = Object.assign(new Activity(), { caseId: 'case-2' });
      response.next([inBatch, outsideBatch]);

      expect(backend.getActivities).toHaveBeenCalledOnce();
      expect(backend.getActivities).toHaveBeenCalledWith('case-1');
      expect(received).toEqual([inBatch]);
    } finally {
      subscription.unsubscribe();
      service.stopPolling();
      response.complete();
    }
  });

  it('polls again at the configured interval', async () => {
    vi.useFakeTimers();
    const { service, backend } = createService({ interval: 5000 });
    let requests = 0;
    backend.getActivities.mockImplementation(() => defer(() => {
      requests += 1;
      return of([]);
    }));

    const subscription = service.pollActivities('case-1').subscribe();
    try {
      expect(backend.getActivities).toHaveBeenCalledWith('case-1');
      expect(requests).toBe(1);
      await vi.advanceTimersByTimeAsync(4999);
      expect(requests).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(requests).toBe(2);
    } finally {
      subscription.unsubscribe();
      service.stopPolling();
      vi.useRealTimers();
    }
  });

  it('delivers the terminal polling error after the configured retry delay', async () => {
    vi.useFakeTimers();
    const failure = new Error('activity request failed');
    const { service, backend } = createService({ retries: 1 });
    let attempts = 0;
    const receivedErrors: unknown[] = [];
    backend.getActivities.mockImplementation(() => defer(() => {
      attempts += 1;
      return throwError(() => failure);
    }));

    const subscription = service.pollActivities('case-1').subscribe({ error: error => receivedErrors.push(error) });
    try {
      expect(attempts).toBe(1);
      expect(receivedErrors).toEqual([]);
      await vi.advanceTimersByTimeAsync(999);
      expect(attempts).toBe(1);
      expect(receivedErrors).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(attempts).toBe(2);
      expect(receivedErrors).toEqual([failure]);
    } finally {
      subscription.unsubscribe();
      service.stopPolling();
      vi.useRealTimers();
    }
  });

  it('routes a terminal poll error to the active public subscription subject', () => {
    const failure = new Error('activity batch failed');
    const { service, backend } = createService({ retries: 0 });
    const logger = vi.spyOn(StructuredLoggerService.prototype, 'error').mockImplementation(() => {});
    backend.getActivities.mockReturnValue(throwError(() => failure));
    const pending = service.subscribeToActivity('case-3', () => {});
    let receivedError: unknown;
    pending.subscribe({ error: error => receivedError = error });

    try {
      service.flushRequests();
      expect(receivedError).toBe(failure);
    } finally {
      pending.unsubscribe();
      service.stopPolling();
      logger.mockRestore();
    }
  });

  it('forwards public poll requests to ActivityService with the supplied case IDs', () => {
    const { service, backend } = createService();
    const subscription = service.pollActivities('case-1', 'case-2').subscribe();

    try {
      expect(backend.getActivities).toHaveBeenCalledOnce();
      expect(backend.getActivities).toHaveBeenCalledWith('case-1', 'case-2');
    } finally {
      subscription.unsubscribe();
      service.stopPolling();
    }
  });

  it('batches unique case IDs in insertion order for each public flush', () => {
    const { service, backend } = createService();
    const subjects = [
      service.subscribeToActivity('case-1', () => {}),
      service.subscribeToActivity('case-2', () => {}),
      service.subscribeToActivity('case-3', () => {}),
      service.subscribeToActivity('case-1', () => {})
    ];

    try {
      service.flushRequests();
      expect(backend.getActivities).toHaveBeenNthCalledWith(1, 'case-1,case-2,case-3');

      subjects.push(
        service.subscribeToActivity('case-4', () => {}),
        service.subscribeToActivity('case-5', () => {})
      );
      service.flushRequests();
      expect(backend.getActivities).toHaveBeenNthCalledWith(2, 'case-4,case-5');
    } finally {
      subjects.forEach(subject => subject.unsubscribe());
      service.stopPolling();
    }
  });

  it('forwards view and edit activity types through the public polling service', async () => {
    const { service, backend } = createService();

    await firstValueFrom(service.postViewActivity('case-view'));
    await firstValueFrom(service.postEditActivity('case-edit'));

    expect(backend.postActivity).toHaveBeenNthCalledWith(1, 'case-view', ActivityService.ACTIVITY_VIEW);
    expect(backend.postActivity).toHaveBeenNthCalledWith(2, 'case-edit', ActivityService.ACTIVITY_EDIT);
  });

  it('does not request activities when polling is disabled', () => {
    const { service, backend } = createService();
    backend.isEnabled = false;

    service.pollActivities('case-disabled').subscribe();

    expect(backend.getActivities).not.toHaveBeenCalled();
  });

  it('does not post view or edit activities when reporting is disabled', () => {
    const { service, backend } = createService();
    backend.isEnabled = false;

    service.postViewActivity('case-view').subscribe();
    service.postEditActivity('case-edit').subscribe();

    expect(backend.postActivity).not.toHaveBeenCalled();
  });

  it('does not enter the Angular zone for a disabled activity subscription', () => {
    const { service, backend, zone } = createService();
    backend.isEnabled = false;
    const subject = service.subscribeToActivity('case-disabled', () => {});

    try {
      expect(zone.runOutsideAngular).not.toHaveBeenCalled();
    } finally {
      subject.unsubscribe();
      service.stopPolling();
    }
  });

  it('exposes the activity service enabled state', () => {
    const { service, backend } = createService();
    expect(service.isEnabled).toBe(true);

    backend.isEnabled = false;
    expect(service.isEnabled).toBe(false);
  });

  it('clears the batch collection timer after flushing pending subscriptions', async () => {
    vi.useFakeTimers();
    const { service, backend } = createService();
    backend.getActivities.mockReturnValue(of([]));
    const flush = vi.spyOn(service, 'flushRequests');
    const subject = service.subscribeToActivity('case-flush', () => {});

    try {
      service.flushRequests();
      expect(backend.getActivities).toHaveBeenCalledOnce();
      expect(flush).toHaveBeenCalledOnce();

      await vi.advanceTimersByTimeAsync(60_000);
      expect(flush).toHaveBeenCalledOnce();
    } finally {
      subject.unsubscribe();
      service.stopPolling();
      vi.useRealTimers();
    }
  });
});
