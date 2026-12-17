import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Component, EnvironmentInjector, createEnvironmentInjector, importProvidersFrom } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, HttpClient, type HttpInterceptor } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { db } from '../../projects/core-lib/i18n/lib/db';
import { RpxTranslationModule, RpxTranslationService, RpxTranslationConfig } from '../../projects/core-lib/i18n/public-api';

@Component({ imports: [RpxTranslationModule], template: '<p>{{ "Hello world" | rpxTranslate }}</p>' })
class TranslationView {}

describe('canonical translation provider scope', () => {
  const config: RpxTranslationConfig = { baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false };

  beforeEach(() => {
    document.cookie = 'exui-preferred-language=en; SameSite=Strict;';
    TestBed.configureTestingModule({ imports: [RpxTranslationModule.forRoot(config), TranslationView] });
  });

  it('forChild retains the root HttpClient identity', () => {
    const parent = TestBed.inject(EnvironmentInjector);
    const child = createEnvironmentInjector([importProvidersFrom(RpxTranslationModule.forChild())], parent);
    try {
      expect(child.get(HttpClient)).toBe(parent.get(HttpClient));
    } finally {
      child.destroy();
    }
  });

  it('forChild inherits the root service and configuration identities', () => {
    const parent = TestBed.inject(EnvironmentInjector);
    const child = createEnvironmentInjector([importProvidersFrom(RpxTranslationModule.forChild())], parent);
    try {
      expect(child.get(RpxTranslationService)).toBe(TestBed.inject(RpxTranslationService));
      expect(child.get(RpxTranslationConfig)).toBe(config);
      expect(RpxTranslationModule.forChild().providers).toBeUndefined();
    } finally {
      child.destroy();
    }
  });

  it('applies the host HTTP interceptor to a Welsh request from a child translation module', async () => {
    const header = 'X-Core-Translation-Test';
    const interceptor: HttpInterceptor = {
      intercept: (request, next) => next.handle(request.clone({ setHeaders: { [header]: 'applied' } }))
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: HTTP_INTERCEPTORS, useValue: interceptor, multi: true },
        provideHttpClientTesting()
      ]
    });

    const parent = TestBed.inject(EnvironmentInjector);
    const child = createEnvironmentInjector([importProvidersFrom(RpxTranslationModule.forChild())], parent);
    const service = child.get(RpxTranslationService);
    const http = TestBed.inject(HttpTestingController);
    const phrase = 'Case status';
    const translation = 'Statws yr achos';
    const values: string[] = [];
    vi.useFakeTimers();
    const cacheRead = vi.spyOn(db.translations, 'where').mockReturnValue({
      equals: () => ({ last: () => Promise.resolve(undefined) })
    } as unknown as ReturnType<typeof db.translations.where>);
    const cacheWrite = vi.spyOn(db.translations, 'bulkAdd').mockResolvedValue(1);

    service.language = 'cy';
    const subscription = service.getTranslation$(phrase).subscribe(value => values.push(value));
    try {
      await vi.advanceTimersByTimeAsync(config.debounceTimeMs);
      const request = http.expectOne({ method: 'POST', url: '/translations/cy' });
      expect(request.request.body).toEqual({ phrases: [phrase] });
      request.flush({ translations: { [phrase]: translation } });

      expect(values.at(-1)).toBe(translation);
      http.verify();
      expect(request.request.headers.get(header)).toBe('applied');
    } finally {
      subscription.unsubscribe();
      service.language = 'en';
      child.destroy();
      cacheRead.mockRestore();
      cacheWrite.mockRestore();
      vi.useRealTimers();
      document.cookie = 'exui-preferred-language=; Max-Age=0; Path=/; SameSite=Strict;';
    }
  });

  it('a child injector can override configuration without replacing the root service', () => {
    const override = { ...config, baseUrl: '/child-translations' };
    const child = createEnvironmentInjector([{ provide: RpxTranslationConfig, useValue: override }], TestBed.inject(EnvironmentInjector));
    try {
      expect(child.get(RpxTranslationConfig)).toBe(override);
      expect(child.get(RpxTranslationService)).toBe(TestBed.inject(RpxTranslationService));
    } finally {
      child.destroy();
    }
  });

  it('renders the real public pipe through the root module', () => {
    const fixture = TestBed.createComponent(TranslationView);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toBe('Hello world');
    fixture.destroy();
  });
});
