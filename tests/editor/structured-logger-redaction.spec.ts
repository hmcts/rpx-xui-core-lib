import { describe, expect, it } from 'vitest';
import { StructuredLoggerService } from '../../projects/core-lib/case/logging/structured-logger.service';

describe('StructuredLoggerService string redaction', () => {
  it('still redacts common sensitive key spellings and bearer values', () => {
    const logger = new StructuredLoggerService();

    expect(logger.redact('Authorization: Bearer synthetic-token, api-key=synthetic-key, auth-context: synthetic-context'))
      .toBe('Authorization: Bearer [REDACTED], api-key=[REDACTED], auth-context: [REDACTED]');
  });

  it('redacts large ordinary unmatched text without excessive backtracking', () => {
    const message = `document-${'a-'.repeat(50_000)}`;
    const logger = new StructuredLoggerService();
    const startedAt = performance.now();

    expect(logger.redact(message)).toBe(message);
    expect(performance.now() - startedAt).toBeLessThan(1_500);
  });
});
