import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Subject, Subscription, firstValueFrom } from 'rxjs';
import { db } from '../../../projects/core-lib/i18n/lib/db';
import { RpxTranslationService } from '../../../projects/core-lib/i18n/lib/rpx-translation.service';

afterEach(() => vi.useRealTimers());

type TranslationReply = { translations: Record<string, string> };
type TranslationRequest = { url: string; body: unknown; reply: Subject<TranslationReply> };

describe('RpxTranslationService request lifecycle', () => {
  let service: RpxTranslationService;
  let requests: Subject<TranslationRequest>;
  let post: Mock<(url: string, body: unknown) => Subject<TranslationReply>>;
  let subscriptions: Subscription[];

  beforeEach(() => {
    document.cookie = 'exui-preferred-language=; Max-Age=0; SameSite=Strict;';
    requests = new Subject<TranslationRequest>();
    subscriptions = [];
    post = vi.fn<(url: string, body: unknown) => Subject<TranslationReply>>().mockImplementation((url, body) => {
      const reply = new Subject<TranslationReply>();
      requests.next({ url, body: structuredClone(body), reply });
      return reply;
    });
    // These request tests model cache misses; real IndexedDB refresh/restore is covered by Playwright.
    vi.spyOn(db.translations, 'where').mockReturnValue({
      equals: () => ({ last: () => Promise.resolve(undefined) })
    } as unknown as ReturnType<typeof db.translations.where>);
    vi.spyOn(db.translations, 'bulkAdd').mockImplementation(() => undefined as never);
    service = new RpxTranslationService({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }, { post } as unknown as HttpClient);
    service.language = 'cy';
  });

  afterEach(() => {
    subscriptions.forEach((subscription) => subscription.unsubscribe());
    requests.complete();
    document.cookie = 'exui-preferred-language=; Max-Age=0; SameSite=Strict;';
  });

  it('batches distinct phrases and deduplicates repeated subscriptions and normalized aliases', async () => {
    const pending = firstValueFrom(requests);
    const notice: string[] = [];
    const alias: string[] = [];
    const hearing: string[] = [];
    subscriptions.push(service.getTranslation$('Notice of charge').subscribe((value) => notice.push(value)));
    subscriptions.push(service.getTranslation$('Notice of charge').subscribe((value) => notice.push(value)));
    subscriptions.push(service.getTranslation$('Notice  of charge').subscribe((value) => alias.push(value)));
    subscriptions.push(service.getTranslation$('Hearing date').subscribe((value) => hearing.push(value)));

    const request = await pending;
    expect(request.url).toBe('/translations/cy');
    expect(request.body).toEqual({ phrases: ['Notice of charge', 'Hearing date'] });
    expect(post).toHaveBeenCalledTimes(1);
    request.reply.next({ translations: { 'Notice of charge': 'Hysbysiad o arwystl', 'Hearing date': 'Dyddiad y gwrandawiad' } });
    request.reply.complete();

    expect(notice.slice(-2)).toEqual(['Hysbysiad o arwystl', 'Hysbysiad o arwystl']);
    expect(alias.at(-1)).toBe('Hysbysiad o arwystl');
    expect(hearing.at(-1)).toBe('Dyddiad y gwrandawiad');
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('shares an already-dispatched request with a late exact-phrase subscriber', async () => {
    vi.useFakeTimers();
    const issued: TranslationRequest[] = [];
    const original: string[] = [];
    const late: string[] = [];
    subscriptions.push(requests.subscribe((request) => issued.push(request)));
    subscriptions.push(service.getTranslation$('Notice of charge').subscribe((value) => original.push(value)));

    await vi.advanceTimersByTimeAsync(20);
    expect(issued).toHaveLength(1);
    expect(issued[0].body).toEqual({ phrases: ['Notice of charge'] });
    expect(original.at(-1)).toBe('Notice of charge [Translation in progress]');

    subscriptions.push(service.getTranslation$('Notice of charge').subscribe((value) => late.push(value)));
    expect(late.at(-1)).toBe('Notice of charge [Translation in progress]');
    await vi.advanceTimersByTimeAsync(20);
    expect(issued).toHaveLength(1);
    expect(post).toHaveBeenCalledTimes(1);

    issued[0].reply.next({ translations: { 'Notice of charge': 'Hysbysiad o arwystl' } });
    issued[0].reply.complete();
    expect(original.at(-1)).toBe('Hysbysiad o arwystl');
    expect(late.at(-1)).toBe('Hysbysiad o arwystl');
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('uses source fallback in production mode and allows a subsequent phrase to translate', async () => {
    const pendingFailure = firstValueFrom(requests);
    const failed: string[] = [];
    subscriptions.push(service.getTranslation$('Notice of charge').subscribe((value) => failed.push(value)));
    const failure = await pendingFailure;
    expect(failure.body).toEqual({ phrases: ['Notice of charge'] });
    expect(failed.at(-1)).toBe('Notice of charge [Translation in progress]');
    failure.reply.error(new HttpErrorResponse({ status: 500, statusText: 'Synthetic failure' }));
    expect(failed.at(-1)).toBe('Notice of charge');
    expect(db.translations.bulkAdd).toHaveBeenCalledWith([
      expect.objectContaining({
        phrase: 'Notice of charge',
        lang: 'cy',
        translation: { translation: 'Notice of charge' },
        validity: expect.any(String)
      })
    ]);

    const pendingRecovery = firstValueFrom(requests);
    const recovered: string[] = [];
    subscriptions.push(service.getTranslation$('Hearing date').subscribe((value) => recovered.push(value)));
    const recovery = await pendingRecovery;
    expect(recovery.url).toBe('/translations/cy');
    expect(recovery.body).toEqual({ phrases: ['Hearing date'] });
    expect(recovered.at(-1)).toBe('Hearing date [Translation in progress]');
    recovery.reply.next({ translations: { 'Hearing date': 'Dyddiad y gwrandawiad' } });
    recovery.reply.complete();
    expect(recovered.at(-1)).toBe('Dyddiad y gwrandawiad');
    expect(failed.at(-1)).toBe('Notice of charge');
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('caches the source fallback after an HTTP failure by default', async () => {
    service = new RpxTranslationService({
      baseUrl: '/translations',
      debounceTimeMs: 20,
      validity: { days: 1 },
      testMode: false
    }, { post } as unknown as HttpClient);
    service.language = 'cy';

    const pendingFailure = firstValueFrom(requests);
    const received: string[] = [];
    subscriptions.push(service.getTranslation$('Notice of charge').subscribe((value) => received.push(value)));
    const request = await pendingFailure;
    expect(request.body).toEqual({ phrases: ['Notice of charge'] });
    request.reply.error(new HttpErrorResponse({ status: 500, statusText: 'Synthetic failure' }));

    expect(received.at(-1)).toBe('Notice of charge');
    expect(db.translations.bulkAdd).toHaveBeenCalledWith([
      expect.objectContaining({
        phrase: 'Notice of charge',
        lang: 'cy',
        translation: { translation: 'Notice of charge' },
        validity: expect.any(String)
      })
    ]);
    expect(post).toHaveBeenCalledTimes(1);
  });
});
