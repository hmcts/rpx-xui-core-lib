import { AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DocumentUrlPipe } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { describe, expect, it } from 'vitest';

// The public legacy formatting pipe is separate from the validated document-opening service.
const config = {
  getRemoteHrsUrl: () => '^https://external\\.dm\\.reform/hearing-recordings',
  getHrsUrl: () => '/hearing-recordings',
  getRemoteDocumentManagementUrl: () => '^https://external\\.dm\\.reform/documents',
  getDocumentManagementUrl: () => '/documents'
} as AbstractAppConfig;

describe('Document URL pipe migration contracts', () => {
  it.each([
    ['Hearing Recording endpoint', 'https://external.dm.reform/hearing-recordings', '/hearing-recordings'],
    ['Document Management endpoint', 'https://external.dm.reform/documents', '/documents'],
    ['Hearing Recording suffix', 'https://external.dm.reform/hearing-recordings/123?download=true#recording', '/hearing-recordings/123?download=true#recording'],
    ['Document Management suffix', 'https://external.dm.reform/documents/123/binary?download=true#document', '/documents/123/binary?download=true#document'],
    ['unmatched Document Management origin', 'https://external.evidence.reform/documents', 'https://external.evidence.reform/documents'],
    ['unmatched Hearing Recording origin', 'https://external.evidence.reform/hearing-recordings', 'https://external.evidence.reform/hearing-recordings']
  ])('preserves the legacy formatting contract for %s', (_description, input, expected) => {
    expect(new DocumentUrlPipe(config).transform(input)).toBe(expected);
  });
});
