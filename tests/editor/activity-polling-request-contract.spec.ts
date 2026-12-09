import { NgZone } from '@angular/core';
import { defer, Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Activity, ActivityPollingService } from '@hmcts/rpx-xui-core-lib/case/activity';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';
import { AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';

export const registered = true;

function createService({ interval = 5000, retries = 0 } = {}) {
  const backend = {
    isEnabled: true,
    getActivities: vi.fn<(...caseIds: string[]) => Observable<Activity[]>>()
  };
  const zone = {
    run: (callback: () => void) => callback(),
    runOutsideAngular: (callback: () => void) => callback()
  };
  const config = {
    getActivityNexPollRequestMs: () => interval,
    getActivityRetry: () => retries,
    getActivityBatchCollectionDelayMs: () => 60_000,
    getActivityMaxRequestPerBatch: () => 25
  };
  const service = new ActivityPollingService(
    backend as never,
    zone as NgZone,
    config as unknown as AbstractAppConfig
  );
  return { service, backend };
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
});
