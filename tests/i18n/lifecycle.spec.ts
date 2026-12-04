import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { HttpClient } from '@angular/common/http';
import { EnvironmentInjector, createEnvironmentInjector, importProvidersFrom } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { liveQuery } from 'dexie';
import { DateTime } from 'luxon';
import { Subject, Subscription, filter, firstValueFrom, from, of, throwError } from 'rxjs';
import { db, Translation } from '../../projects/core-lib/i18n/lib/db';
import { RpxTranslationModule, RpxTranslationService } from '../../projects/core-lib/i18n/public-api';

afterEach(() => vi.useRealTimers());

describe('translation provider lifecycle', () => {
  const debounceTimeMs = 20;
  const config = { baseUrl: '/translations', debounceTimeMs, validity: { days: 1 }, testMode: false };
  let post: Mock;
  let reply: Subject<{ translations: Record<string, string> }>;
  let cacheResult: Promise<undefined>;

  beforeEach(() => {
    document.cookie = 'exui-preferred-language=en; SameSite=Strict;';
    TestBed.configureTestingModule({});
    reply = new Subject();
    post = vi.fn().mockReturnValue(reply);
    cacheResult = Promise.resolve(undefined);
    vi.spyOn(db.translations, 'where').mockImplementation((() => ({
      equals: () => ({ last: () => cacheResult })
    })) as unknown as typeof db.translations.where);
    vi.spyOn(db.translations, 'bulkAdd').mockImplementation(() => undefined as never);
  });

  afterEach(() => {
    reply.complete();
    document.cookie = 'exui-preferred-language=; Max-Age=0; SameSite=Strict;';
  });

  function owner(): EnvironmentInjector {
    return createEnvironmentInjector([
      importProvidersFrom(RpxTranslationModule.forRoot(config)),
      { provide: HttpClient, useValue: { post } }
    ], TestBed.inject(EnvironmentInjector));
  }

  it('releases a phrase cache observer only when its final subscriber leaves', async () => {
    vi.useFakeTimers();
    const injector = owner();
    const service = injector.get(RpxTranslationService);
    service.language = 'cy';
    const translated = service.getTranslation$('Hello');
    const first = translated.subscribe();
    const second = translated.subscribe();
    await vi.advanceTimersByTimeAsync(0);
    const observer = (service as unknown as { cacheSubscriptions: Record<string, Subscription> }).cacheSubscriptions.Hello;
    expect(observer.closed).toBe(false);
    first.unsubscribe();
    expect(observer.closed).toBe(false);
    second.unsubscribe();
    expect(observer.closed).toBe(true);
    const lookups = vi.mocked(db.translations.where).mock.calls.length;
    service.language = 'en';
    service.language = 'cy';
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    expect(db.translations.where).toHaveBeenCalledTimes(lookups);
    expect(post).not.toHaveBeenCalled();
    const fresh = service.getTranslation$('Hello').subscribe();
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    expect(post).toHaveBeenCalledTimes(1);
    fresh.unsubscribe();
    injector.destroy();
  });

  it('does not retain cache observers for values that cannot be translated', async () => {
    vi.useFakeTimers();
    const injector = owner();
    const service = injector.get(RpxTranslationService);
    service.language = 'cy';
    const values: string[] = [];
    const subscription = service.getTranslation$('1234-5678').subscribe(value => values.push(value));
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    expect(values).toEqual(['1234-5678']);
    expect(db.translations.where).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    subscription.unsubscribe();
    injector.destroy();
  });

  it('does not enqueue a phrase whose subscriber leaves during its cache-miss notification', async () => {
    vi.useFakeTimers();
    const injector = owner();
    const service = injector.get(RpxTranslationService);
    service.language = 'cy';
    const subscription = service.getTranslation$('Hello').subscribe(value => {
      if (value.includes('[Translation in progress]')) subscription.unsubscribe();
    });
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    expect(post).not.toHaveBeenCalled();
    injector.destroy();
  });

  it('does not recreate a phrase unsubscribed by a sibling during a language change', async () => {
    vi.useFakeTimers();
    const injector = owner();
    const service = injector.get(RpxTranslationService);
    const sibling: { subscription?: Subscription } = {};
    const first = service.getTranslation$('Hello').subscribe(value => {
      if (service.language === 'en' && value === 'Hello') sibling.subscription?.unsubscribe();
    });
    sibling.subscription = service.getTranslation$('Goodbye').subscribe();
    service.language = 'cy';
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    reply.next({ translations: { Hello: 'Helo', Goodbye: 'Hwyl' } });
    service.language = 'en';
    const lookups = vi.mocked(db.translations.where).mock.calls.length;
    service.language = 'cy';
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    expect(db.translations.where).toHaveBeenCalledTimes(lookups + 1);
    first.unsubscribe();
    sibling.subscription.unsubscribe();
    injector.destroy();
  });

  it('does not dispatch a pending batch after its owner is destroyed', async () => {
    vi.useFakeTimers();
    const injector = owner();
    const service = injector.get(RpxTranslationService);
    service.language = 'cy';
    const subscription = service.getTranslation$('Hello').subscribe();
    await vi.advanceTimersByTimeAsync(0);
    injector.destroy();
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    expect(post).not.toHaveBeenCalled();
    subscription.unsubscribe();
  });

  it('cancels an in-flight request when its owner is destroyed', async () => {
    vi.useFakeTimers();
    const injector = owner();
    const service = injector.get(RpxTranslationService);
    service.language = 'cy';
    const values: string[] = [];
    const subscription = service.getTranslation$('Hello').subscribe((value) => values.push(value));
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    expect(post).toHaveBeenCalledTimes(1);
    injector.destroy();
    reply.next({ translations: { Hello: 'Helo' } });
    expect(values.at(-1)).toBe('Hello [Translation in progress]');
    expect(db.translations.bulkAdd).not.toHaveBeenCalled();
    expect(reply.observed).toBe(false);
    subscription.unsubscribe();
  });

  it('cancels all overlapping requests when their owner is destroyed', async () => {
    vi.useFakeTimers();
    const secondReply = new Subject<{ translations: Record<string, string> }>();
    post.mockReturnValueOnce(reply).mockReturnValueOnce(secondReply);
    const injector = owner();
    const service = injector.get(RpxTranslationService);
    service.language = 'cy';
    const first = service.getTranslation$('Hello').subscribe();
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    const second = service.getTranslation$('Goodbye').subscribe();
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    expect(post).toHaveBeenCalledTimes(2);
    injector.destroy();
    expect(reply.observed).toBe(false);
    expect(secondReply.observed).toBe(false);
    reply.next({ translations: { Hello: 'Helo' } });
    secondReply.next({ translations: { Goodbye: 'Hwyl' } });
    expect(db.translations.bulkAdd).not.toHaveBeenCalled();
    first.unsubscribe();
    second.unsubscribe();
  });

  it('stops response processing if a subscriber destroys the owner', async () => {
    vi.useFakeTimers();
    const injector = owner();
    const service = injector.get(RpxTranslationService);
    service.language = 'cy';
    const first = service.getTranslation$('Hello').subscribe((value) => {
      if (value === 'Helo') injector.destroy();
    });
    const secondValues: string[] = [];
    const second = service.getTranslation$('Goodbye').subscribe((value) => secondValues.push(value));
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    reply.next({ translations: { Hello: 'Helo', Goodbye: 'Hwyl' } });
    expect(secondValues.at(-1)).toBe('Goodbye [Translation in progress]');
    expect(db.translations.bulkAdd).not.toHaveBeenCalled();
    first.unsubscribe();
    second.unsubscribe();
  });

  it('stops cache-miss processing if a subscriber destroys the owner', async () => {
    vi.useFakeTimers();
    const injector = owner();
    const service = injector.get(RpxTranslationService);
    service.language = 'cy';
    const values: string[] = [];
    const subscription = service.getTranslation$('Hello').subscribe((value) => {
      values.push(value);
      if (value.includes('[Translation in progress]')) injector.destroy();
    });
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    expect(values.at(-1)).toBe('Hello [Translation in progress]');
    expect(post).not.toHaveBeenCalled();
    subscription.unsubscribe();
  });

  it('stops a language change when its subscriber destroys the owner', async () => {
    vi.useFakeTimers();
    const injector = owner();
    const service = injector.get(RpxTranslationService);
    service.language = 'cy';
    const values: string[] = [];
    const phrase = service.getTranslation$('Hello').subscribe((value) => values.push(value));
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    reply.next({ translations: { Hello: 'Helo' } });
    const language = service.language$.subscribe((value) => {
      if (value === 'en') injector.destroy();
    });
    service.language = 'en';
    expect(values.at(-1)).toBe('Helo');
    phrase.unsubscribe();
    language.unsubscribe();
  });

  it('ignores a cache lookup that finishes after its owner is destroyed', async () => {
    vi.useFakeTimers();
    let resolveCache!: (value: undefined) => void;
    cacheResult = new Promise((resolve) => { resolveCache = resolve; });
    const injector = owner();
    const service = injector.get(RpxTranslationService);
    service.language = 'cy';
    const subscription = service.getTranslation$('Hello').subscribe();
    await vi.advanceTimersByTimeAsync(0);
    injector.destroy();
    resolveCache(undefined);
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    expect(post).not.toHaveBeenCalled();
    subscription.unsubscribe();
  });

  it('stops observing cached translations when its owner is destroyed', async () => {
    const phrase = 'EXUI lifecycle cache proof';
    vi.mocked(db.translations.where).mockRestore();
    await db.open();
    const id = await db.translations.add(Translation.create(phrase, 'cy', { translation: 'Helo' }, DateTime.now().plus({ days: 1 }).toISO()!));
    const injector = owner();
    try {
      const service = injector.get(RpxTranslationService);
      service.language = 'cy';
      const values: string[] = [];
      const translations = service.getTranslation$(phrase);
      const subscription = translations.subscribe((value) => values.push(value));
      await firstValueFrom(translations.pipe(filter((value) => value === 'Helo')));
      const observer = (service as unknown as { cacheSubscriptions: Record<string, Subscription> }).cacheSubscriptions[phrase];
      expect(observer.closed).toBe(false);
      injector.destroy();
      expect(observer.closed).toBe(true);
      const changed = firstValueFrom(from(liveQuery(() => db.translations.get(id))).pipe(filter((value) => value?.translation.translation === 'New value')));
      await db.translations.update(id, { translation: { translation: 'New value' } });
      await changed;
      await Promise.resolve();
      expect(values.at(-1)).toBe('Helo');
      subscription.unsubscribe();
    } finally {
      if (!injector.destroyed) injector.destroy();
      await db.translations.delete(id);
      db.close();
    }
  });

  it('keeps the root service active when a forChild injector is destroyed', async () => {
    vi.useFakeTimers();
    const root = owner();
    const service = root.get(RpxTranslationService);
    const child = createEnvironmentInjector([importProvidersFrom(RpxTranslationModule.forChild())], root);
    expect(child.get(RpxTranslationService)).toBe(service);
    service.language = 'cy';
    const values: string[] = [];
    const subscription = service.getTranslation$('Hello').subscribe((value) => values.push(value));
    child.destroy();
    await vi.advanceTimersByTimeAsync(debounceTimeMs);
    expect(post).toHaveBeenCalledTimes(1);
    reply.next({ translations: { Hello: 'Helo' } });
    reply.next({ translations: { Hello: 'Unwanted second response' } });
    expect(values.at(-1)).toBe('Helo');
    expect(db.translations.bulkAdd).toHaveBeenCalledTimes(1);
    root.destroy();
    subscription.unsubscribe();
  });

  for (const outcome of ['success', 'failure']) {
    it(`handles a synchronously completed HTTP ${outcome}`, async () => {
    vi.useFakeTimers();
      post.mockReturnValue(outcome === 'success'
        ? of({ translations: { Hello: 'Helo' } })
        : throwError(() => new Error('Synthetic error')));
      const injector = owner();
      const service = injector.get(RpxTranslationService);
      const values: string[] = [];
      service.language = 'cy';
      const subscription = service.getTranslation$('Hello').subscribe((value) => values.push(value));
      await vi.advanceTimersByTimeAsync(debounceTimeMs);
      expect(values.at(-1)).toBe(outcome === 'success' ? 'Helo' : 'Hello');
      injector.destroy();
      subscription.unsubscribe();
    });
  }
});
