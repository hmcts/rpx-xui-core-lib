import { AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DocumentUrlPipe } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { describe, expect, it } from 'vitest';

// The public legacy formatting pipe is separate from the validated document-opening service.
const config = {
  getRemoteHrsUrl: () => '^https://external\\.dm\\.reform/hearing-recordings',
  getHrsUrl: () => '/hearing-recordings',
  getRemoteDocumentManagementUrl: () => '^https://external\\.dm\\.reform/documents',
  getDocumentManagementUrl: () => '/documents'
};
const toolkitHrsUrl = 'http://localhost:1234/hearing-recordings';
const toolkitDocumentManagementUrl = 'http://localhost:1234/documents';
const toolkitConfig = {
  ...config,
  getHrsUrl: () => toolkitHrsUrl,
  getDocumentManagementUrl: () => toolkitDocumentManagementUrl
};

describe('Document URL pipe migration contracts', () => {
  const cases: [description: string, input: string, expected: string, toolkitExpected?: string][] = [
    ['Hearing Recording endpoint', 'https://external.dm.reform/hearing-recordings', '/hearing-recordings', toolkitHrsUrl],
    ['Document Management endpoint', 'https://external.dm.reform/documents', '/documents', toolkitDocumentManagementUrl],
    ['Hearing Recording suffix', 'https://external.dm.reform/hearing-recordings/123?download=true#recording', '/hearing-recordings/123?download=true#recording'],
    ['Document Management suffix', 'https://external.dm.reform/documents/123/binary?download=true#document', '/documents/123/binary?download=true#document'],
    ['unmatched Document Management origin', 'https://external.evidence.reform/documents', 'https://external.evidence.reform/documents'],
    ['unmatched Hearing Recording origin', 'https://external.evidence.reform/hearing-recordings', 'https://external.evidence.reform/hearing-recordings']
  ];
  it.each(cases)('preserves the legacy formatting contract for %s', (_description, input, expected, toolkitExpected) => {
    expect(new DocumentUrlPipe(config as AbstractAppConfig).transform(input)).toBe(expected);
    if (toolkitExpected !== undefined) {
      expect(new DocumentUrlPipe(toolkitConfig as AbstractAppConfig).transform(input)).toBe(toolkitExpected);
    }
  });
});
