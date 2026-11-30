import { Component, signal, Type, provideZonelessChangeDetection, importProvidersFrom } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { NgComponentOutlet } from '@angular/common';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { checkboxesBeCheckedValidator } from '@hmcts/rpx-xui-core-lib/forms/validation';

@Component({
  selector: 'loading-proof', imports: [NgComponentOutlet, ReactiveFormsModule],
  template: `<main><h1>Selective loading proof</h1>
    <form [formGroup]="form"><label><input type="checkbox" formControlName="choice"> Choice</label></form>
    <p data-testid="validity">{{form.valid ? 'valid' : 'invalid'}}</p>
    <button (click)="loadDate()">Load date</button><button (click)="loadSession()">Load session error</button>
    @if (loadError()) { <p role="alert">{{loadError()}}</p> }
    <ng-container *ngComponentOutlet="view(); inputs: inputs()" /></main>`,
})
class ProductionLoadingProof {
  readonly form = new FormGroup({ choice: new FormControl(false, { nonNullable: true }) }, checkboxesBeCheckedValidator());
  readonly date = new FormControl('');
  readonly view = signal<Type<unknown> | null>(null);
  readonly inputs = signal<Record<string, unknown>>({});
  readonly loadError = signal<string | null>(null);
  async loadDate() {
    const { DatePage } = await import('./date-page');
    this.inputs.set({ date: this.date });
    this.view.set(DatePage);
  }
  async loadSession() {
    try {
      const { SessionPage } = await import('./session-page');
      this.inputs.set({});
      this.view.set(SessionPage);
      this.loadError.set(null);
    } catch {
      this.loadError.set('The session page could not be loaded. Your current form is unchanged.');
    }
  }
}
void bootstrapApplication(ProductionLoadingProof, { providers: [provideZonelessChangeDetection(), provideHttpClient(), importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/synthetic', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }))] });
