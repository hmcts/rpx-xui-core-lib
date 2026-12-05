import { describe, expect, it, vi } from 'vitest';
import { AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DocumentManagementService } from '@hmcts/rpx-xui-core-lib/case/read-fields';

function createDocumentManagement() {
  const config = {
    getRemoteHrsUrl: () => '.*(\\/hearing-recordings)',
    getHrsUrl: () => '/hearing-recordings',
    getRemoteDocumentManagementUrl: () => '.*(\\/documents)',
    getDocumentManagementUrl: () => '/documents',
    getDocumentManagementUrlV2: () => '/documentsv2',
    getCdamExclusionList: () => 'LEGACY'
  } as unknown as AbstractAppConfig;
  const service = Object.assign(Object.create(DocumentManagementService.prototype), { appConfig: config }) as DocumentManagementService;
  vi.spyOn(service, 'setCaseInfo').mockImplementation(() => undefined);
  vi.spyOn(service, 'isDocumentSecureModeEnabled').mockReturnValue(true);
  return service;
}

describe('Document binary URL safety', () => {
  it('rewrites canonical remote Document Management URLs to the configured same-origin proxy', () => {
    const service = createDocumentManagement();
    expect(service.getDocumentBinaryUrl({
      document_binary_url: 'https://dm-store-aat.service.core-compute-aat.internal/documents/123/binary?token=one'
    })).toBe('/documentsv2/123/binary?token=one');
  });

  it('rewrites canonical Hearing Recording URLs to the configured same-origin route', () => {
    const service = createDocumentManagement();
    expect(service.getDocumentBinaryUrl({
      document_binary_url: 'https://hrs.example.test/hearing-recordings/123'
    })).toBe('/hearing-recordings/123');
  });

  it('keeps the configured CDAM exclusion on the legacy document route', () => {
    const service = createDocumentManagement();
    vi.spyOn(service, 'isDocumentSecureModeEnabled').mockReturnValue(false);
    expect(service.getDocumentBinaryUrl({
      document_binary_url: 'https://dm-store-aat.service.core-compute-aat.internal/documents/123/binary'
    })).toBe('/documents/123/binary');
  });

  it('rewrites a remote document endpoint to the local proxy instead of returning its remote origin', () => {
    const service = createDocumentManagement();
    expect(service.getDocumentBinaryUrl({
      document_binary_url: 'https://remote-origin.example/documents/123/binary'
    })).toBe('/documentsv2/123/binary');
  });

  it.each([
    ['external URL outside the configured document routes', 'https://evil.example/phishing.html'],
    ['protocol-relative external URL', '//evil.example/phishing.html'],
    ['JavaScript URL', 'javascript:alert(document.domain)'],
    ['data URL', 'data:text/html,<script>alert(1)</script>'],
    ['newline before a document-looking path', 'https://evil.example/a\n/documents/123/binary']
  ])('rejects a %s instead of returning it as an openable URL', (_description, documentBinaryUrl) => {
    const service = createDocumentManagement();
    expect(service.getDocumentBinaryUrl({ document_binary_url: documentBinaryUrl })).toBe('');
  });
});
