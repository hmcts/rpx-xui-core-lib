import { provideHttpClient } from '@angular/common/http';
import { Component, DestroyRef, importProvidersFrom, inject, provideAppInitializer, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { CreateCaseFiltersModule } from '@hmcts/rpx-xui-core-lib/case/create-case-filters';
import type { CreateCaseFiltersSelection } from '@hmcts/rpx-xui-core-lib/case/create-case-filters';
import {
  AbstractAppConfig, AuthService, HttpErrorService, HttpService, LoadingService, OrderService, USER_DETAILS
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import { JurisdictionService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

function initialiseFixtureSession(): void {
  const storage = inject(SessionStorageService);
  const previous = storage.getItem(USER_DETAILS);
  const fixture = JSON.stringify({ roles: ['fixture-caseworker-create'] });
  storage.setItem(USER_DETAILS, fixture);

  const restore = () => {
    if (storage.getItem(USER_DETAILS) !== fixture) return;
    if (previous === null) storage.removeItem(USER_DETAILS);
    else storage.setItem(USER_DETAILS, previous);
  };
  window.addEventListener('pagehide', restore, { once: true });
  inject(DestroyRef).onDestroy(() => {
    window.removeEventListener('pagehide', restore);
    restore();
  });
}

@Component({
  selector: 'core-test-host',
  imports: [CreateCaseFiltersModule],
  template: `
    <main>
      <h1>Create Case intake</h1>
      <p>Choose a jurisdiction, case type and event using synthetic definitions.</p>
      <p>Family has several choices. Tribunal selects its only eligible event automatically.</p>
      <label><input #disabled type="checkbox" (change)="startDisabled.set(disabled.checked)">Disable Start</label>
      <ccd-create-case-filters startButtonText="Start" [isDisabled]="startDisabled()"
        (selectionSubmitted)="started($event)">
      </ccd-create-case-filters>
      <div role="status">
        @if (result(); as started) {
          <dl data-testid="intake-start-selection">
            <dt>Jurisdiction</dt><dd>{{ started.selection.jurisdictionId }}</dd>
            <dt>Case type</dt><dd>{{ started.selection.caseTypeId }}</dd>
            <dt>Event</dt><dd>{{ started.selection.eventId }}</dd>
          </dl>
          <p data-testid="intake-jurisdiction-state">Shared jurisdiction is {{ started.jurisdictionId }}, current case type is {{ started.caseTypeId }}.</p>
        } @else {
          <p>No selection started.</p>
        }
      </div>
    </main>
  `
})
class CreateCaseFiltersGallery {
  private readonly jurisdictionService = inject(JurisdictionService);
  readonly startDisabled = signal(false);
  readonly result = signal<{ selection: CreateCaseFiltersSelection; jurisdictionId?: string; caseTypeId?: string } | null>(null);

  started(selection: CreateCaseFiltersSelection): void {
    const current = this.jurisdictionService.getSelectedJurisdiction().getValue();
    this.result.set({ selection, jurisdictionId: current?.id, caseTypeId: current?.currentCaseType?.id });
  }
}

export function startCreateCaseFiltersGallery() {
  return bootstrapApplication(CreateCaseFiltersGallery, {
    providers: [
      provideAppInitializer(initialiseFixtureSession),
      importProvidersFrom(RpxTranslationModule.forRoot({
        baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false
      })),
      provideHttpClient(),
      { provide: AbstractAppConfig, useValue: { getApiUrl: () => '/create-case-filters-fixture' } },
      AuthService,
      HttpService,
      HttpErrorService,
      LoadingService,
      OrderService,
      JurisdictionService
    ]
  });
}
