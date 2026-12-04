import { HttpHeaders } from '@angular/common/http';
import type { CaseView } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { CaseEventData, DRAFT_PREFIX } from '../../projects/core-lib/case/editor-source/lib/shared/domain';
import { DraftService } from '../../projects/core-lib/case/editor-source/lib/shared/services/draft/draft.service';
import { HttpErrorService, HttpService } from '../../projects/core-lib/case/editor-source/lib/shared/services/http';

const eventData = { event: { id: 'create', summary: 'Summary', description: 'Description' }, event_token: 'token' } as CaseEventData;

function setup() {
  const draftView: CaseView = {
    case_id: '123',
    case_type: { id: 'CASE', name: 'Synthetic case', description: 'Case type description',
      jurisdiction: { id: 'TEST', name: 'Test jurisdiction', description: 'Jurisdiction description' } },
    state: { id: 'Draft', name: 'Draft state', description: 'State description' },
    channels: ['online'],
    tabs: [{ id: 'details', label: 'Details', fields: [] }],
    triggers: [{ id: 'resume', name: 'Resume draft', description: 'Resume event' }],
    events: [{ id: 7, timestamp: '2026-01-02T10:00:00Z', summary: 'Draft saved', comment: 'Synthetic comment',
      event_id: 'save', event_name: 'Save draft', state_id: 'Draft', state_name: 'Draft state',
      user_id: 11, user_last_name: 'Example', user_first_name: 'Synthetic',
      significant_item: { type: 'document', description: 'Synthetic item', url: '/synthetic/document' } }]
  };
  const http = {
    get: vi.fn<HttpService['get']>(() => of(draftView)),
    post: vi.fn<HttpService['post']>(() => of({ id: 'draft-123' })),
    put: vi.fn<HttpService['put']>(() => of({ id: 'draft-123' })),
    delete: vi.fn<HttpService['delete']>(() => of({}))
  };
  const config = {
    getCreateOrUpdateDraftsUrl: vi.fn(() => '/case-types/CASE/drafts'),
    getViewOrDeleteDraftsUrl: vi.fn((id: string) => `/drafts/${id}`)
  };
  const errors = { setError: vi.fn() };
  const service = new DraftService(http as unknown as HttpService, config as unknown as AbstractAppConfig,
    errors as unknown as HttpErrorService);
  return { service, http, config, errors, draftView };
}

function expectHeaders(options: { headers?: HttpHeaders } | undefined, mediaType: string) {
  expect(options?.headers?.get('experimental')).toBe('true');
  expect(options?.headers?.get('Accept')).toBe(mediaType);
  expect(options?.headers?.get('Content-Type')).toBe('application/json');
}

describe('DraftService Toolkit parity', () => {
  it('creates a draft with the expected endpoint, body, and media type', async () => {
    const { service, http } = setup();
    await expect(firstValueFrom(service.createDraft('CASE', eventData))).resolves.toEqual({ id: 'draft-123' });
    expect(http.post).toHaveBeenCalledOnce();
    const [url, body, options] = http.post.mock.calls[0];
    expect(url).toBe('/case-types/CASE/drafts');
    expect(body).toBe(eventData);
    expect(options.observe).toBe('body');
    expectHeaders(options, DraftService.V2_MEDIATYPE_DRAFT_CREATE);
  });

  it('updates a draft with its normalized identifier and update media type', async () => {
    const { service, http } = setup();
    await expect(firstValueFrom(service.createOrUpdateDraft('CASE', `${DRAFT_PREFIX}123`, eventData)))
      .resolves.toEqual({ id: 'draft-123' });
    expect(http.put).toHaveBeenCalledOnce();
    const [url, body, options] = http.put.mock.calls[0];
    expect(url).toBe('/case-types/CASE/drafts/123');
    expect(body).toBe(eventData);
    expect(options.observe).toBe('body');
    expectHeaders(options, DraftService.V2_MEDIATYPE_DRAFT_UPDATE);
    expect(http.post).not.toHaveBeenCalled();
  });

  it('routes an absent draft identifier through create', async () => {
    const { service, http } = setup();
    await firstValueFrom(service.createOrUpdateDraft('CASE', '', eventData));
    expect(http.post).toHaveBeenCalledOnce();
    expect(http.put).not.toHaveBeenCalled();
  });

  it('reads and deletes using the normalized draft identifier and operation media types', async () => {
    const { service, http, config, draftView } = setup();
    await expect(firstValueFrom(service.getDraft(`${DRAFT_PREFIX}123`))).resolves.toEqual(draftView);
    await firstValueFrom(service.deleteDraft(`${DRAFT_PREFIX}123`));
    expect(config.getViewOrDeleteDraftsUrl).toHaveBeenNthCalledWith(1, '123');
    expect(config.getViewOrDeleteDraftsUrl).toHaveBeenNthCalledWith(2, '123');
    expect(http.get).toHaveBeenCalledOnce();
    expect(http.delete).toHaveBeenCalledOnce();
    expect(http.get.mock.calls[0][0]).toBe('/drafts/123');
    expect(http.delete.mock.calls[0][0]).toBe('/drafts/123');
    expect(http.get.mock.calls[0][1].observe).toBe('body');
    expect(http.delete.mock.calls[0][1].observe).toBe('body');
    expectHeaders(http.get.mock.calls[0][1], DraftService.V2_MEDIATYPE_DRAFT_READ);
    expectHeaders(http.delete.mock.calls[0][1], DraftService.V2_MEDIATYPE_DRAFT_DELETE);
  });

  it('records and rethrows the original error for each draft operation', async () => {
    const { service, http, errors } = setup();
    const failure = new Error('draft request failed');
    http.post.mockReturnValue(throwError(() => failure));
    http.put.mockReturnValue(throwError(() => failure));
    http.get.mockReturnValue(throwError(() => failure));
    http.delete.mockReturnValue(throwError(() => failure));

    const operations = [
      service.createDraft('CASE', eventData),
      service.updateDraft('CASE', '123', eventData),
      service.getDraft(`${DRAFT_PREFIX}123`),
      service.deleteDraft(`${DRAFT_PREFIX}123`)
    ];
    for (const operation of operations) {
      await expect(firstValueFrom(operation)).rejects.toBe(failure);
    }
    expect(errors.setError).toHaveBeenCalledTimes(4);
    for (let index = 0; index < 4; index += 1) {
      expect(errors.setError).toHaveBeenNthCalledWith(index + 1, failure);
    }
  });
});
