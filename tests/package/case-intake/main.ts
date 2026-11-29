import { JsonPipe } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { Component, importProvidersFrom, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { bootstrapApplication } from '@angular/platform-browser';
import { CreateCaseFiltersModule } from '@hmcts/rpx-xui-core-lib/case/create-case-filters';
import type { CreateCaseFiltersSelection } from '@hmcts/rpx-xui-core-lib/case/create-case-filters';
import { DefinitionsService } from '@hmcts/rpx-xui-core-lib/case/definitions';
import {
  AbstractAppConfig, AuthService, HttpErrorService, HttpService, LoadingService, OrderService
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import { JurisdictionService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import type { Jurisdiction } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

type Action =
  | { action: 'announced'; jurisdictionId: string; caseTypeId: string | null }
  | { action: 'started'; selection: CreateCaseFiltersSelection; sharedJurisdiction: boolean; sharedCaseType: boolean };

@Component({
  selector: 'loading-proof',
  imports: [CreateCaseFiltersModule, JsonPipe],
  template: `
    <h1>Create Case intake fixture</h1>
    <label><input #disabled type="checkbox" (change)="disableStart.set(disabled.checked)">Disable Start</label>
    <ccd-create-case-filters startButtonText="Start" [isDisabled]="disableStart()"
      (selectionSubmitted)="start($event)">
    </ccd-create-case-filters>
    <output data-testid="actions">{{ actions() | json }}</output>

    <button type="button" (click)="lookUpCaseTypes()">Look up case types</button>
    <output data-testid="definition-response">{{ response() | json }}</output>
    <output data-testid="loading-states">{{ loadingStates() | json }}</output>
  `
})
class IntakeHost {
  private readonly state = inject(JurisdictionService);
  private readonly definitions = inject(DefinitionsService);
  private readonly loading = inject(LoadingService);
  private currentAnnouncement: Jurisdiction | null = null;

  readonly disableStart = signal(false);
  readonly actions = signal<Action[]>([]);
  readonly loadingStates = signal<boolean[]>([]);
  readonly response = signal<unknown>(null);

  constructor() {
    this.state.selectedJurisdiction.pipe(takeUntilDestroyed()).subscribe(jurisdiction => {
      this.currentAnnouncement = jurisdiction;
      this.actions.update(history => [...history, {
        action: 'announced', jurisdictionId: jurisdiction.id, caseTypeId: jurisdiction.currentCaseType?.id ?? null
      }]);
    });
    this.loading.isLoading.pipe(takeUntilDestroyed()).subscribe(loading => {
      this.loadingStates.update(history => [...history, loading]);
    });
  }

  start(selection: CreateCaseFiltersSelection): void {
    const active = this.state.getSelectedJurisdiction().getValue();
    const selectedType = active?.caseTypes.find(caseType => caseType.id === selection.caseTypeId);
    this.actions.update(history => [...history, {
      action: 'started', selection,
      sharedJurisdiction: !!active && active === this.currentAnnouncement,
      sharedCaseType: !!selectedType && active?.currentCaseType === selectedType
    }]);
  }

  lookUpCaseTypes(): void {
    this.loading.addSharedSpinner(this.loading.register());
    this.definitions.getCaseTypes('Family', 'create').subscribe({
      next: values => this.response.set(values),
      error: ({ status, message, path }) => this.response.set({ status, message, path })
    });
  }
}

void bootstrapApplication(IntakeHost, {
  providers: [
    importProvidersFrom(RpxTranslationModule.forRoot({
      baseUrl: '/fixture/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false
    })),
    provideHttpClient(withInterceptors([(request, next) => next(request.clone({
      setHeaders: { 'X-Intake-Host': 'installed' }
    }))])),
    AuthService,
    HttpService,
    HttpErrorService,
    LoadingService,
    OrderService,
    JurisdictionService,
    { provide: AbstractAppConfig, useValue: { getApiUrl: () => '/fixture/ccd' } }
  ]
});
