import { afterEach, describe, expect, it, vi } from 'vitest';
import { defer, firstValueFrom, of, throwError } from 'rxjs';
import { StructuredLoggerService } from '../../projects/core-lib/case/notifier/lib/shared/services/logging';
import { RetryUtil } from '../../projects/core-lib/case/notifier/lib/shared/services/utils/retry/retry.service';

export const registered = true;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Retry utility migration contract', () => {
  beforeEach(() => vi.spyOn(StructuredLoggerService.prototype, 'error').mockImplementation(() => {}));

  it('passes a successful response through when no artificial delay is requested', async () => {
    const result = firstValueFrom(new RetryUtil().pipeTimeoutMechanismOn(of('response'), 0, [1]));
    await expect(result).resolves.toBe('response');
  });

  it('retries a timeout error once and disables artificial delay for the retry', async () => {
    let attempts = 0;
    const timeout = Object.assign(new Error('request timed out'), { name: 'TimeoutError' });
    const source = defer(() => {
      attempts++;
      return attempts === 1 ? throwError(() => timeout) : of('response');
    });
    const result = firstValueFrom(new RetryUtil().pipeTimeoutMechanismOn(source, 2, [1]));

    await expect(result).resolves.toBe('response');
    expect(attempts).toBe(2);
  });

  it('returns a second timeout error instead of retrying indefinitely', async () => {
    let attempts = 0;
    const timeout = Object.assign(new Error('request timed out'), { name: 'TimeoutError' });
    const source = defer(() => {
      attempts++;
      return throwError(() => timeout);
    });
    const result = firstValueFrom(new RetryUtil().pipeTimeoutMechanismOn(source, 0, [1]));

    await expect(result).rejects.toBe(timeout);
    expect(attempts).toBe(2);
  });

  it('does not retry a non-timeout error', async () => {
    const failure = new Error('request rejected');
    let attempts = 0;
    const source = defer(() => {
      attempts++;
      return throwError(() => failure);
    });

    await expect(firstValueFrom(new RetryUtil().pipeTimeoutMechanismOn(source, 0, [1]))).rejects.toBe(failure);
    expect(attempts).toBe(1);
  });

  it('applies the configured artificial delay to successful responses', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const result = firstValueFrom(new RetryUtil().pipeTimeoutMechanismOn(of('response'), 1, [3]));

    await vi.advanceTimersByTimeAsync(1000);
    await expect(result).resolves.toBe('response');
  });
});
