import { afterEach, describe, expect, it, vi } from 'vitest';
import { StructuredLogEntry, StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';

export const registered = true;

describe('StructuredLoggerService Toolkit source parity', () => {
  afterEach(() => vi.restoreAllMocks());

  it('redacts sensitive structured context and preserves ordinary fields', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const logger = new StructuredLoggerService();

    logger.warn('Request failed', {
      safeField: 'visible',
      authContext: { userId: 'sentinel-user' },
      authorisation: 'sentinel-authorisation',
      token: 'sentinel-token',
      nested: { password: 'sentinel-password', clientSecret: 'sentinel-client' },
      headers: [
        { name: 'Authorization', value: 'Bearer sentinel-header' },
        { key: 'refreshToken', values: ['sentinel-refresh'] }
      ]
    });

    const entry = warn.mock.calls[0][0] as StructuredLogEntry;
    const context = entry.context as Record<string, unknown>;
    const nested = context.nested as Record<string, unknown>;
    const headers = context.headers as Array<Record<string, unknown>>;
    const serialized = JSON.stringify(entry);

    expect(entry.level).toBe('warn');
    expect(entry.message).toBe('Request failed');
    expect(entry.timestamp).toEqual(expect.any(String));
    expect(context.safeField).toBe('visible');
    expect(context.authContext).toBe('[REDACTED]');
    expect(context.authorisation).toBe('[REDACTED]');
    expect(context.token).toBe('[REDACTED]');
    expect(nested.password).toBe('[REDACTED]');
    expect(nested.clientSecret).toBe('[REDACTED]');
    expect(headers[0].value).toBe('[REDACTED]');
    expect(headers[1].values).toBe('[REDACTED]');
    for (const sentinel of ['sentinel-user', 'sentinel-authorisation', 'sentinel-token', 'sentinel-password',
      'sentinel-client', 'sentinel-header', 'sentinel-refresh']) {
      expect(serialized).not.toContain(sentinel);
    }
  });

  it('redacts bearer credentials and sensitive properties in error details', () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const logger = new StructuredLoggerService();
    const error = new Error('Authorization: Bearer sentinel-error-token') as Error & { token?: string };
    error.token = 'sentinel-error-property';

    logger.error('Activity request failed', { error });

    const entry = errorLog.mock.calls[0][0] as StructuredLogEntry;
    const serialized = JSON.stringify(entry);

    expect(serialized).toContain('Bearer [REDACTED]');
    expect(serialized).not.toContain('sentinel-error-token');
    expect(serialized).not.toContain('sentinel-error-property');
  });

  it('redacts sensitive key-value text while retaining ordinary values', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const logger = new StructuredLoggerService();

    logger.warn('Request failed', {
      details: 'caseId=123 password=sentinel-password auth context: sentinel-auth api key=sentinel-api-key'
    });

    const entry = warn.mock.calls[0][0] as StructuredLogEntry;
    const details = (entry.context as Record<string, string>).details;
    const serialized = JSON.stringify(entry);

    expect(details).toContain('caseId=123');
    expect(details).toContain('password=[REDACTED]');
    expect(details).toContain('auth context: [REDACTED]');
    expect(details).toContain('api key=[REDACTED]');
    for (const sentinel of ['sentinel-password', 'sentinel-auth', 'sentinel-api-key']) {
      expect(serialized).not.toContain(sentinel);
    }
  });

  it('redacts standalone bearer values in string context', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const logger = new StructuredLoggerService();

    logger.warn('Request failed', { details: 'Bearer sentinel.abc_123-456~+/=' });

    const entry = warn.mock.calls[0][0] as StructuredLogEntry;
    const details = (entry.context as Record<string, string>).details;

    expect(details).toBe('Bearer [REDACTED]');
    expect(JSON.stringify(entry)).not.toContain('sentinel.abc_123-456');
  });

  it('handles circular context without exposing or serializing the original cycle', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const logger = new StructuredLoggerService();
    const context: Record<string, unknown> = { safeField: 'visible', token: 'sentinel-circular-token' };
    context.self = context;

    logger.warn('Circular context', context);

    const entry = warn.mock.calls[0][0] as StructuredLogEntry;
    const redactedContext = entry.context as Record<string, unknown>;

    expect(redactedContext.safeField).toBe('visible');
    expect(redactedContext.token).toBe('[REDACTED]');
    expect(redactedContext.self).toBe('[Circular]');
    expect(JSON.stringify(entry)).not.toContain('sentinel-circular-token');
  });
});
