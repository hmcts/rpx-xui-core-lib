import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

const original = {
  client_context: {
    user_task: { task_data: { id: 'task-1', description: 'Café; Ready; ŵ; 😀; £ &; accepted' }, complete_task: true },
    user_language: { language: 'cy' },
    retained: 'A;B',
  },
};

function createService(responseHeader: boolean) {
  const session = { getItem: vi.fn().mockReturnValue(JSON.stringify(original)), setItem: vi.fn() };
  const post = vi.fn((_url: string, _payload: object, { headers }: { headers: HttpHeaders }) => {
    const response = responseHeader ? new HttpHeaders({ 'Client-Context': headers.get('Client-Context') }) : new HttpHeaders();
    return of(new HttpResponse({ headers: response, body: { id: 'edited' } }));
  });
  const service = new CasesService(...[
    { post }, { getCaseDataUrl: () => '/api/ccd' }, null, null, null, null, session, null,
  ] as unknown as ConstructorParameters<typeof CasesService>);
  const caseView = { case_id: '101' } as Parameters<typeof service.createEvent>[0];
  const event = { event: { id: 'edit' }, data: {} } as Parameters<typeof service.createEvent>[1];
  return { submit: () => service.createEvent(caseView, event), post, session, event };
}

describe('Client-Context event response', () => {
  it('preserves ASCII ampersands in the whole task context through the base64 header', async () => {
    const { submit, post, session, event } = createService(true);
    await expect(firstValueFrom(submit())).resolves.toEqual({ id: 'edited' });
    expect(session.getItem).toHaveBeenCalledExactlyOnceWith('clientContext');
    expect(post).toHaveBeenCalledExactlyOnceWith('/api/ccd/cases/101/events', event, {
      headers: expect.any(HttpHeaders), observe: 'response',
    });
    const expected = JSON.stringify(original).replace('Café; Ready; ŵ; 😀; £ &; accepted', 'Caf&#233;; Ready; &#373;; &#55357;&#56832;; £ &; accepted');
    expect(post.mock.calls[0][2].headers.get('Client-Context')).toBe(window.btoa(expected));
    expect(session.setItem).toHaveBeenCalledExactlyOnceWith('clientContext', JSON.stringify(original));
  });

  it('leaves the stored context untouched when the event response has no header', async () => {
    const { submit, session } = createService(false);
    await expect(firstValueFrom(submit())).resolves.toEqual({ id: 'edited' });
    expect(session.setItem).not.toHaveBeenCalled();
  });
});
