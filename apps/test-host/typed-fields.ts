import { JsonPipe, NgFor } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, NgModule } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { CaseField, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService, PaletteModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldTypeSanitiser, FormValueService, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

function field(id: string, label: string, type: string, value: unknown, mandatory = true): CaseField {
  return Object.assign(new CaseField(), { id, label, value,
    display_context: mandatory ? 'MANDATORY' : 'OPTIONAL', field_type: { id: type, type,
      ...(['FixedRadioList', 'MultiSelectList'].includes(type)
        ? { fixed_list_items: [{ code: 'a', label: 'Alpha' }, { code: 'b', label: 'Beta' }] } : {}) } });
}

const dynamicOptions = [{ code: 'one', label: 'One' }, { code: 'two', label: 'Two' }];

function dynamicField(id: string, label: string, type: string, value: unknown, listItems = dynamicOptions): CaseField {
  return Object.assign(new CaseField(), { id, label, value, list_items: listItems,
    display_context: 'MANDATORY', field_type: { id: type, type } });
}

function dynamicMultiField(): CaseField {
  const source = new URLSearchParams(globalThis.location.search).get('dynamic-multi');
  const field = dynamicField('Dynamic multi', 'Dynamic multi', 'DynamicMultiSelectList', null);
  field.list_items = [];
  field.value = source === 'explicit' ? [dynamicOptions[1]] : null;
  field.formatted_value = { list_items: dynamicOptions, value: [dynamicOptions[0]] };
  return field;
}

@Component({
  selector: 'core-test-host', standalone: false,
  template: `<main>
    <h1>Typed case editing</h1>
    <p>Real Core writers use fictional values. Show submission displays diagnostic form data, including invalid values, and sends no case.</p>
    <form [formGroup]="form" (ngSubmit)="submit()">
      <label for="typed-safe">Unrelated note</label>
      <input id="typed-safe" type="text" formControlName="safe" />
      <ccd-field-write *ngFor="let field of editable" [caseField]="field" [caseFields]="fields" [formGroup]="form" idPrefix="typed_" />
      <button type="button" (click)="form.get('amount')?.reset()">Reset amount</button>
      <button type="button" (click)="form.get('amount')?.disable()">Disable amount</button>
      <button type="button" (click)="form.get('amount')?.enable()">Enable amount</button>
      <button type="button" (click)="checkValues()">Check values</button>
      <button type="submit">Show submission</button>
    </form>
    <h2>Form validity</h2><p data-testid="typed-validity">{{ form.status }}</p>
    <h2 *ngIf="dynamicMode">Live field values</h2><pre *ngIf="dynamicMode" data-testid="typed-values">{{ form.getRawValue() | json }}</pre>
    <h2>Submission payload</h2><pre data-testid="typed-submission">{{ submission | json }}</pre>
  </main>`
})
class TypedFieldsGallery {
  constructor(private readonly changeDetectorRef: ChangeDetectorRef) {}

  checkValues(): void {
    this.form.markAllAsTouched();
    this.changeDetectorRef.detectChanges();
  }
  readonly dynamicMode = new URLSearchParams(globalThis.location.search).get('mode') === 'dynamic';
  readonly postcodeMode = new URLSearchParams(globalThis.location.search).get('mode') === 'postcode';
  readonly dynamicFields = this.dynamicMode ? [
    dynamicField('Dynamic list', 'Dynamic list', 'DynamicList', null),
    dynamicField('Dynamic radio', 'Dynamic radio', 'DynamicRadioList', null),
    dynamicMultiField()
  ] : [];
  readonly editable = [field('amount', 'Amount', 'MoneyGBP', '1230'), field('quantity', 'Quantity', 'Number', '2'),
    field('decision', 'Decision', 'YesOrNo', false), field('route', 'Route', 'FixedRadioList', 'a'),
    field('neighbour', 'Neighbour route', 'FixedRadioList', 'a'), field('options', 'Required options', 'MultiSelectList', []),
    ...this.dynamicFields,
    ...(this.postcodeMode ? [field('advanced-postcode', 'Postcode', 'Postcode', '')] : [])];
  readonly fields = [...this.editable, field('safe', 'Unrelated note', 'Text', 'Keep this note', false)];
  readonly form = new FormGroup<Record<string, AbstractControl>>({ safe: new FormControl('Keep this note') });
  submission: object | null = null;

  submit(): void {
    const service = new FormValueService(new FieldTypeSanitiser());
    const payload = { data: service.sanitise(structuredClone(this.form.getRawValue())) };
    service.sanitiseDynamicLists(this.fields, payload);
    service.clearNonCaseFields(payload.data, this.fields);
    this.submission = payload.data;
  }
}

@NgModule({
  imports: [BrowserModule, JsonPipe, NgFor, ReactiveFormsModule, NoopAnimationsModule, PaletteModule,
    StoreModule.forRoot({}), EffectsModule.forRoot([]), RpxTranslationModule.forRoot({
      baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false })],
  declarations: [TypedFieldsGallery], providers: [provideRouter([], withDisabledInitialNavigation()),
    provideHttpClient(), provideCoreMarkdown(), SessionStorageService, CaseFieldService],
  bootstrap: [TypedFieldsGallery]
})
class TypedFieldsGalleryModule {}

export function startTypedFieldsGallery() { return platformBrowser().bootstrapModule(TypedFieldsGalleryModule); }
