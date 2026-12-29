import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';

@Component({
  selector: 'core-translation-host',
  imports: [RpxTranslationModule],
  template: `<main>
    <h1>Translation diagnostic pilot</h1>
    <p>{{ failure ? 'Simulated service failure' : 'Local synthetic translation service' }}</p>
    <a [href]="failure ? '/translation' : '/translation?scenario=failure'">{{ failure ? 'Try a successful response' : 'Try service failure' }}</a>
    @if (translations.language === 'en') {
      <button type="button" (click)="translations.language = 'cy'">Cymraeg</button>
    } @else {
      <button type="button" (click)="translations.language = 'en'">English</button>
    }
    <p data-testid="language">{{ translations.language }}</p>
    <p>Untranslated text</p>
    @let translated = phrase | rpxTranslate;
    <p data-testid="translation" [attr.lang]="translated === 'Helo byd' ? 'cy' : 'en'">{{ translated }}</p>
  </main>`,
})
class TranslationGallery {
  readonly scenario = new URLSearchParams(window.location.search).get('scenario');
  readonly failure = this.scenario === 'failure' || this.scenario === 'test-mode';
  // The synthetic gallery has one Welsh response; source, loading and failure text are English.
  readonly phrase: string = this.failure ? 'Service unavailable' : 'Hello world';
  constructor(public translations: RpxTranslationService) {}
}

export function startTranslationGallery() {
  const scenario = new URLSearchParams(window.location.search).get('scenario');
  const failure = scenario === 'failure' || scenario === 'test-mode';
  const legacyFailureCache = scenario === 'legacy-failure-cache';
  const cacheFailureFallback = scenario === 'uncached-failure' || scenario === 'test-mode' ? false : legacyFailureCache ? true : undefined;
  return bootstrapApplication(TranslationGallery, {
    providers: [importProvidersFrom(RpxTranslationModule.forRoot({
      baseUrl: failure ? '/translations/failure' : '/translations', debounceTimeMs: 20, validity: { days: 1 },
      testMode: scenario === 'test-mode' || legacyFailureCache,
      ...(cacheFailureFallback === undefined ? {} : { cacheFailureFallback }),
    }))],
  }).then(appRef => {
    Object.assign(window, { whenTranslationStable: () => appRef.whenStable() });
    return appRef;
  });
}
