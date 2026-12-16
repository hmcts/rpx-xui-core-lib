import { AsyncPipe } from '@angular/common';
import { Component, importProvidersFrom, inject } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { LoadingSpinnerModule } from '@hmcts/rpx-xui-core-lib/ui/loading-spinner';
import { LoadingService } from '@hmcts/rpx-xui-core-lib/ui/loading-state';

@Component({
  selector: 'core-spinner-host',
  imports: [LoadingSpinnerModule],
  template: `<main>
    <div style="position:relative; z-index:100">
      <button type="button" (click)="message = 'Searching'">Custom message</button>
      <button type="button" (click)="translations.language = 'cy'">Cymraeg</button>
      @if (visible) {
        <button type="button" (click)="visible = false">Stop Spinner</button>
      } @else {
        <button type="button" (click)="visible = true">Start Spinner</button>
      }
    </div>
    @if (visible) {
      <xuilib-loading-spinner />
      <xuilib-loading-spinner [loadingText]="message" />
    }
  </main>`,
})
class SpinnerGallery {
  message = 'Loading';
  visible = new URLSearchParams(window.location.search).get('initial') !== 'hidden';
  constructor(public translations: RpxTranslationService) {}
}

@Component({
  selector: 'core-spinner-host',
  imports: [AsyncPipe, LoadingSpinnerModule],
  template: `<main>
    <div style="position:relative; z-index:100">
      <button type="button" (click)="registerLoading()">Register loading</button>
      <button type="button" (click)="unregisterLoading()">Unregister loading</button>
      <output data-testid="loading-token-count">{{ loadingTokens.length }}</output>
    </div>
    @if (isLoading$ | async) {
      <xuilib-loading-spinner />
    }
  </main>`,
})
class LoadingOperationsGallery {
  private readonly loadingService = inject(LoadingService);
  readonly isLoading$ = this.loadingService.isLoading;
  readonly loadingTokens: string[] = [];

  registerLoading(): void {
    this.loadingTokens.push(this.loadingService.register());
  }

  unregisterLoading(): void {
    const token = this.loadingTokens.shift();
    if (token) {
      this.loadingService.unregister(token);
    }
  }
}

export function startSpinnerGallery() {
  const gallery = new URLSearchParams(window.location.search).get('operations') === '1'
    ? LoadingOperationsGallery
    : SpinnerGallery;
  return bootstrapApplication(gallery, {
    providers: [importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }))],
  });
}
