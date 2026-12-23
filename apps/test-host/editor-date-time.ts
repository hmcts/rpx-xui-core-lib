import { provideHttpClient } from '@angular/common/http';
import { JsonPipe } from '@angular/common';
import { ChangeDetectorRef, Component, NgModule, OnDestroy } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { CaseField, FormatTranslatorService, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService, PaletteModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { asapScheduler, observeOn, Subscription } from 'rxjs';

@Component({
  selector: 'core-test-host',
  standalone: false,
  template: `<main><h1>Editor date-time input</h1>
    <ccd-field-write [caseField]="field" [caseFields]="fields" [formGroup]="form"></ccd-field-write>
    <p data-testid="date-time-value">{{dateTimeControl?.value}}</p>
    <p data-testid="date-time-status">{{dateTimeControl?.status}}</p>
    <p data-testid="date-time-errors">{{dateTimeErrors}}</p>
  </main>`
})
class DateTimeGallery implements OnDestroy {
  private readonly statusChanges: Subscription;

  constructor(private readonly changeDetectorRef: ChangeDetectorRef) {
    // The writer can register its control after this view has already been checked.
    this.statusChanges = this.form.statusChanges.pipe(observeOn(asapScheduler))
      .subscribe(() => this.changeDetectorRef.markForCheck());
  }

  ngOnDestroy(): void { this.statusChanges.unsubscribe(); }
  readonly field = Object.assign(new CaseField(), {
    id: 'test-date-time', label: 'Example date and time', display_context: 'MANDATORY',
    display_context_parameter: '#DATETIMEENTRY(dd-MM-yyyy HH:mm)',
    field_type: { id: 'DateTime', type: 'DateTime' },
    value: '2021-04-09T10:30:00.000'
  });
  readonly fields = [this.field];
  readonly form = new FormGroup<Record<string, AbstractControl>>({});

  get dateTimeControl(): FormControl | null {
    const control = this.form.get(this.field.id);
    return control instanceof FormControl ? control : null;
  }

  get dateTimeErrors(): string { return JSON.stringify(this.dateTimeControl?.errors ?? null); }

}

@NgModule({
  imports: [BrowserModule, JsonPipe, ReactiveFormsModule, NoopAnimationsModule, PaletteModule,
    StoreModule.forRoot({}), EffectsModule.forRoot([]),
    RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false })],
  declarations: [DateTimeGallery],
  providers: [provideRouter([], withDisabledInitialNavigation()), provideHttpClient(), provideCoreMarkdown(),
    FormatTranslatorService, SessionStorageService, CaseFieldService],
  bootstrap: [DateTimeGallery]
})
class DateTimeGalleryModule {}

export function startEditorDateTimeGallery() {
  return platformBrowser().bootstrapModule(DateTimeGalleryModule);
}
