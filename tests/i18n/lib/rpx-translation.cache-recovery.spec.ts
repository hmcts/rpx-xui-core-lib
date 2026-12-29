import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { db, Translation } from '../../../projects/core-lib/i18n/lib/db';
import { TranslatedData } from '../../../projects/core-lib/i18n/lib/models/translated-data.model';
import { RpxTranslationService } from '../../../projects/core-lib/i18n/lib/rpx-translation.service';

afterEach(() => vi.useRealTimers());

const config = { baseUrl: '/translations', debounceTimeMs: 10, validity: { days: 1 }, testMode: false };

async function waitFor<T>(probe: () => T | undefined | Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    const value = await probe();
    if (value !== undefined) return value;
    await new Promise<void>(resolve => setTimeout(resolve, 5));
  }
  throw new Error('Timed out waiting for cache or request state');
}

describe('translation real cache recovery', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let services: RpxTranslationService[];
  let warning: MockInstance<typeof console.warn>;
  let expectsDeleteWarning: boolean;

  function createService(overrides: { cacheFailureFallback?: boolean } = {}): RpxTranslationService {
    const service = new RpxTranslationService({ ...config, ...overrides }, client);
    services.push(service);
    service.language = 'cy';
    return service;
  }

  function nextRequest(): Promise<TestRequest> {
    return waitFor(() => http.match('/translations/cy')[0]);
  }

  beforeEach(async () => {
    document.cookie = 'exui-preferred-language=; Max-Age=0; SameSite=Strict;';
    await db.open();
    await db.translations.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    services = [];
    expectsDeleteWarning = false;
    warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(async () => {
    services.forEach(service => service.ngOnDestroy());
    http.verify({ ignoreCancelled: true });
    await db.translations.clear();
    db.close();
    if (expectsDeleteWarning) {
      expect(warning.mock.calls.length).toBeGreaterThan(0);
      for (const args of warning.mock.calls) expect(args).toEqual(['Translation cache delete failed']);
    } else {
      expect(warning.mock.calls).toEqual([]);
    }
    document.cookie = 'exui-preferred-language=; Max-Age=0; SameSite=Strict;';
  });

  for (const validity of [{}, { days: 0 }, { days: -1 }]) {
    it(`does not write already-expired cache rows for validity ${JSON.stringify(validity)}`, async () => {
      const bulkAdd = vi.spyOn(db.translations, 'bulkAdd');
      const service = new RpxTranslationService({ ...config, validity }, client);
      services.push(service);
      service.language = 'cy';
      const values: string[] = [];
      service.getTranslation$('source').subscribe(value => values.push(value));
      (await nextRequest()).flush({ translations: { source: 'Welsh value' } });
      expect(values.at(-1)).toBe('Welsh value');
      expect(bulkAdd).not.toHaveBeenCalled();
      expect(await db.translations.count()).toBe(0);
      await new Promise<void>(resolve => setTimeout(resolve, config.debounceTimeMs * 5));
      expect(http.match('/translations/cy')).toEqual([]);
    });
  }

  it('purges persisted translations and cancels active writes before a new session', async () => {
    await db.translations.add(Translation.create('Fictional person', 'cy', { translation: 'Synthetic private value' }, '2999-01-01T00:00:00.000Z'));
    const service = createService();
    const subscription = service.getTranslation$('source').subscribe();
    const pending = await nextRequest();
    await (service as RpxTranslationService & { clearCache(): Promise<void> }).clearCache();
    expect(pending.cancelled).toBe(true);
    expect(subscription.closed).toBe(true);
    expect(await db.translations.count()).toBe(0);
    expect(() => pending.flush({ translations: { source: 'stale' } })).toThrow();
    const fresh = service.getTranslation$('new session label').subscribe();
    (await nextRequest()).flush({ translations: { 'new session label': 'Fresh Welsh value' } });
    await waitFor(async () => (await db.translations.count()) === 1 ? true : undefined);
    expect((await db.translations.toArray()).map(row => row.phrase)).toEqual(['new session label']);
    fresh.unsubscribe();
  });

  it('does not restore old cache rows when a subscriber purges during response delivery', async () => {
    const service = createService();
    let purge: Promise<void> | undefined;
    const first = service.getTranslation$('first').subscribe(value => {
      if (value === 'Helo') purge = service.clearCache();
    });
    const second = service.getTranslation$('second').subscribe();
    (await nextRequest()).flush({ translations: { first: 'Helo', second: 'Hwyl' } });
    expect(purge).toBeDefined();
    await purge;
    expect(first.closed).toBe(true);
    expect(second.closed).toBe(true);
    expect(await db.translations.count()).toBe(0);
  });

  it('rejects a failed storage purge instead of claiming that the cache was cleared', async () => {
    const service = createService();
    const failure = new Error('Synthetic storage unavailable');
    const clear = vi.spyOn(db.translations, 'clear').mockRejectedValueOnce(failure);
    try {
      await expect(service.clearCache()).rejects.toBe(failure);
    } finally {
      clear.mockRestore();
    }
  });

  it('removes expired rows on database reopen even when their phrases are never requested', async () => {
    await db.translations.bulkAdd([
      Translation.create('expired private label', 'cy', { translation: 'expired' }, '2000-01-01T00:00:00.000Z'),
      Translation.create('invalid expiry', 'cy', { translation: 'invalid' }, 'bad-date'),
      Translation.create('valid label', 'cy', { translation: 'valid' }, '2999-01-01T00:00:00.000Z')
    ]);
    db.close();
    await db.open();
    expect((await db.translations.toArray()).map(row => row.phrase)).toEqual(['valid label']);
    http.expectNone('/translations/cy');
  });

  it('keeps literal values out of requests and real IndexedDB across language changes', async () => {
    const service = createService();
    const values: string[] = [];
    const literal = 'Fictional Person 123';
    service.getTranslationWithReplacements$('Hello %NAME%!', {}, { NAME: literal }).subscribe(value => values.push(value));
    const request = await nextRequest();
    expect(JSON.stringify(request.request.body)).not.toContain(literal);
    request.flush({ translations: { Hello: 'Helo', '!': '!' } });
    await waitFor(async () => (await db.translations.count()) > 0 ? true : undefined);
    expect(values.at(-1)).toBe('Helo ' + literal + '!');
    expect(JSON.stringify(await db.translations.toArray())).not.toContain(literal);
    service.language = 'en';
    service.language = 'cy';
    await new Promise<void>(resolve => setTimeout(resolve, config.debounceTimeMs * 5));
    expect(JSON.stringify(http.match('/translations/cy').map(req => req.request.body))).not.toContain(literal);
    expect(JSON.stringify(await db.translations.toArray())).not.toContain(literal);
  });

  for (const kind of ['invalid', 'expired']) {
    it(`recovers from a rejected ${kind} deletion with real IndexedDB and a fresh service`, async () => {
      expectsDeleteWarning = true;
      const data = kind === 'invalid' ? { translation: null } as unknown as TranslatedData : { translation: 'old' };
      const validity = kind === 'expired' ? '2000-01-01T00:00:00.000Z' : '2999-01-01T00:00:00.000Z';
      await db.translations.add(Translation.create('source', 'cy', data, validity));
      const deletion = vi.spyOn(db.translations, 'delete').mockRejectedValue(new Error('synthetic failure'));
      const service = createService();
      const values: string[] = [];
      service.getTranslation$('source').subscribe(value => values.push(value));
      (await nextRequest()).flush({ translations: { source: 'new' } });
      await waitFor(async () => (await db.translations.toArray()).length === 2 ? true : undefined);
      // Observe for longer than the debounce interval so another request cannot be hidden.
      await new Promise<void>(resolve => setTimeout(resolve, config.debounceTimeMs * 5));
      expect(values.at(-1)).toBe('new');
      expect(http.match('/translations/cy')).toEqual([]);
      expect(deletion).toHaveBeenCalled();
      expect(console.warn).toHaveBeenCalledWith('Translation cache delete failed');
      service.ngOnDestroy();
      const fresh = createService();
      const restored: string[] = [];
      fresh.getTranslation$('source').subscribe(value => restored.push(value));
      await waitFor(() => restored.includes('new') ? true : undefined);
      await new Promise<void>(resolve => setTimeout(resolve, config.debounceTimeMs * 5));
      expect(restored.at(-1)).toBe('new');
      expect(http.match('/translations/cy')).toEqual([]);
    });
  }

  it('persists a source fallback by default and reuses it in a fresh service after failure', async () => {
    const service = createService();
    const values: string[] = [];
    service.getTranslation$('source').subscribe(value => values.push(value));

    (await nextRequest()).flush({}, { status: 503, statusText: 'Synthetic Service Unavailable' });

    expect(values.at(-1)).toBe('source');
    await waitFor(async () => (await db.translations.count()) === 1 ? true : undefined);
    expect((await db.translations.toArray())[0].translation).toEqual({ translation: 'source' });

    service.ngOnDestroy();
    const recovered = createService();
    const recoveredValues: string[] = [];
    recovered.getTranslation$('source').subscribe(value => recoveredValues.push(value));
    await waitFor(() => recoveredValues.includes('source') ? true : undefined);
    await new Promise<void>(resolve => setTimeout(resolve, config.debounceTimeMs * 5));

    expect(recoveredValues.at(-1)).toBe('source');
    expect(http.match('/translations/cy')).toEqual([]);
  });

  it('persists a test-mode fallback by default and reuses it in a fresh service after failure', async () => {
    const createTestModeService = (): RpxTranslationService => {
      const service = new RpxTranslationService({ ...config, testMode: true }, client);
      services.push(service);
      service.language = 'cy';
      return service;
    };
    const service = createTestModeService();
    const values: string[] = [];
    service.getTranslation$('source').subscribe(value => values.push(value));

    (await nextRequest()).flush({}, { status: 503, statusText: 'Synthetic Service Unavailable' });

    expect(values.at(-1)).toBe('[Test translation for source]');
    await waitFor(async () => (await db.translations.count()) === 1 ? true : undefined);
    expect((await db.translations.toArray())[0].translation).toEqual({ translation: '[Test translation for source]' });

    service.ngOnDestroy();
    const recovered = createTestModeService();
    const recoveredValues: string[] = [];
    recovered.getTranslation$('source').subscribe(value => recoveredValues.push(value));
    await waitFor(() => recoveredValues.includes('[Test translation for source]') ? true : undefined);
    await new Promise<void>(resolve => setTimeout(resolve, config.debounceTimeMs * 5));

    expect(http.match('/translations/cy')).toEqual([]);
  });

  it('allows a source fallback after a transient service failure without caching it, then retries when caching is disabled', async () => {
    const bulkAdd = vi.spyOn(db.translations, 'bulkAdd');
    const service = createService({ cacheFailureFallback: false });
    const values: string[] = [];
    service.getTranslation$('source').subscribe(value => values.push(value));

    const failedRequest = await nextRequest();
    failedRequest.flush({}, { status: 503, statusText: 'Synthetic Service Unavailable' });

    expect(values.at(-1)).toBe('source');
    expect(bulkAdd).not.toHaveBeenCalled();
    expect(await db.translations.count()).toBe(0);

    service.ngOnDestroy();
    const recovered = createService({ cacheFailureFallback: false });
    const recoveredValues: string[] = [];
    recovered.getTranslation$('source').subscribe(value => recoveredValues.push(value));
    const retry = await nextRequest();
    expect(retry.request.body).toEqual({ phrases: ['source'] });
    retry.flush({ translations: { source: 'new Welsh translation' } });

    expect(recoveredValues.at(-1)).toBe('new Welsh translation');
    await waitFor(async () => (await db.translations.count()) === 1 ? true : undefined);
    expect((await db.translations.toArray())[0].translation).toEqual({ translation: 'new Welsh translation' });
    recovered.ngOnDestroy();
  });

  it('retries a failed phrase in the same service after a bounded cooldown', async () => {
    const service = createService({ cacheFailureFallback: false });
    const values: string[] = [];
    const original = service.getTranslation$('source').subscribe(value => values.push(value));
    (await nextRequest()).flush({}, { status: 503, statusText: 'Synthetic unavailable' });
    expect(values.at(-1)).toBe('source');
    const immediate = service.getTranslation$('source').subscribe();
    await new Promise<void>(resolve => setTimeout(resolve, config.debounceTimeMs * 5));
    expect(http.match('/translations/cy')).toEqual([]);
    const now = Date.now;
    vi.spyOn(Date, 'now').mockImplementation(() => now() + 31000);
    const later = service.getTranslation$('source').subscribe();
    const retry = await nextRequest();
    expect(retry.request.body).toEqual({ phrases: ['source'] });
    retry.flush({ translations: { source: 'Recovered Welsh' } });
    expect(values.at(-1)).toBe('Recovered Welsh');
    original.unsubscribe();
    immediate.unsubscribe();
    later.unsubscribe();
  });

  it('keeps a malformed response fallback stable then recovers after a language cycle', async () => {
    const service = createService();
    const values: string[] = [];
    service.getTranslation$('source').subscribe(value => values.push(value));
    (await nextRequest()).flush({ translations: { source: null } });
    expect(values.at(-1)).toBe('source');
    const repeated: string[] = [];
    service.getTranslation$('source').subscribe(value => repeated.push(value));
    expect(repeated).toEqual(['source']);
    expect(await db.translations.count()).toBe(0);
    expect(http.match('/translations/cy')).toEqual([]);
    service.language = 'en';
    service.language = 'cy';
    (await nextRequest()).flush({ translations: { source: 'new' } });
    await waitFor(async () => (await db.translations.count()) === 1 ? true : undefined);
    expect(values.at(-1)).toBe('new');
    service.ngOnDestroy();
    const fresh = createService();
    const restored: string[] = [];
    fresh.getTranslation$('source').subscribe(value => restored.push(value));
    await waitFor(() => restored.includes('new') ? true : undefined);
    expect(http.match('/translations/cy')).toEqual([]);
  });
});
