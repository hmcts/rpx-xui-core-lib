import { JsonPipe, NgFor, NgIf } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { Component, NgModule } from '@angular/core';
import { AbstractControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { CaseField, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService, PaletteModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

function field(id: string, label: string, type: string, value: unknown = null, displayContext = 'MANDATORY'): CaseField {
  const items = {
    FixedList: [{ code: 'one', label: 'One', order: 1 }, { code: 'two', label: 'Two', order: 2 }],
    FixedRadioList: [{ code: 'alpha', label: 'Alpha', order: 1 }, { code: 'beta', label: 'Beta', order: 2 }],
    MultiSelectList: [{ code: 'red', label: 'Red', order: 1 }, { code: 'blue', label: 'Blue', order: 2 }]
  }[type];
  return Object.assign(new CaseField(), {
    id, label, value, display_context: displayContext,
    field_type: { id: type, type, ...(items ? { fixed_list_items: items } : {}) }
  });
}

function complexField(id: string, label: string, children: CaseField[]): CaseField {
  const result = field(id, label, 'Complex', null, 'OPTIONAL');
  result.field_type.complex_fields = children;
  return result;
}

@Component({
  selector: 'core-test-host', standalone: false,
  template: `<main>
    <h1>Toolkit field controls</h1>
    <p>Use synthetic values only. This page exercises Core field writers and sends no case.</p>
    <form [formGroup]="form">
      <ng-container *ngFor="let field of fields">
        <ccd-field-read *ngIf="field.display_context === 'READONLY'" [caseField]="field" [formGroup]="form" />
        <ccd-field-write *ngIf="field.display_context !== 'READONLY'" [caseField]="field" [caseFields]="fields" [formGroup]="form" idPrefix="toolkit_" />
      </ng-container>
      <button type="button" (click)="form.markAllAsTouched()">Check values</button>
    </form>
    <output data-testid="field-status">{{ form.status }}</output>
    <pre data-testid="field-values">{{ form.getRawValue() | json }}</pre>
    @if (showStructuredFields) {
      <section data-testid="structured-fields">
        <h2>Structured field controls</h2>
        <ccd-field-write [caseField]="structuredField" [formGroup]="structuredForm" />
        <pre data-testid="structured-values">{{ structuredForm.value | json }}</pre>
      </section>
    }
    @if (showRequiredStructuredField) {
      <section data-testid="required-structured-field">
        <h2>Mandatory structured field controls</h2>
        <ccd-field-write [caseField]="requiredStructuredField" [formGroup]="requiredStructuredForm" />
        <output data-testid="required-structured-status">{{ requiredStructuredForm.status }}</output>
        <output data-testid="required-complex-status">{{ requiredStructuredForm.get('required-complex')?.status }}</output>
        <pre data-testid="required-structured-values">{{ requiredStructuredForm.value | json }}</pre>
      </section>
    }
    @if (suppliedDocument) {
      <section data-testid="document-rich-text">
        <h2>Document rich text</h2>
        <ccd-field-read [caseField]="documentPreview" />
        <ccd-field-write [caseField]="documentNotes" [formGroup]="documentNotesForm" />
        <output data-testid="document-notes-status">{{ documentNotesForm.status }}</output>
        <pre data-testid="document-notes-value">{{ documentNotesForm.value | json }}</pre>
      </section>
    }
    @if (showPaletteDispatch) {
      <ccd-field-read data-testid="palette-unsupported-read" [caseField]="unsupported" />
      <ccd-field-write data-testid="palette-unsupported-write" [caseField]="unsupported" [formGroup]="paletteDispatchForm" />
      <ccd-field-read data-testid="palette-unknown-launcher-read" [caseField]="unknownLauncher" />
      <ccd-field-write data-testid="palette-unknown-launcher-write" [caseField]="unknownLauncher" [formGroup]="paletteDispatchForm" />
    }
  </main>`
})
class ToolkitFieldControlsGallery {
  readonly fields = [
    field('mandatory-text', 'Text field', 'Text'),
    field('mandatory-number', 'Number field', 'Number'),
    field('mandatory-email', 'Email field', 'Email'),
    field('mandatory-phone', 'Phone field', 'PhoneUK'),
    field('mandatory-text-area', 'Text area field', 'TextArea'),
    field('mandatory-yes-no', 'Yes or no field', 'YesOrNo'),
    field('mandatory-fixed-list', 'Fixed list field', 'FixedList'),
    field('mandatory-fixed-radio', 'Fixed radio field', 'FixedRadioList'),
    field('mandatory-multi-select', 'Multi select field', 'MultiSelectList', []),
    field('money-amount', 'Money amount', 'MoneyGBP'),
    field('optional-note', 'Optional note', 'Text', null, 'OPTIONAL'),
    field('read-only-note', 'Read-only note', 'Text', 'Read-only value', 'READONLY')
  ];
  readonly form = new FormGroup<Record<string, AbstractControl>>({});
  readonly showStructuredFields = new URLSearchParams(window.location.search).has('structured-fields');
  readonly structuredForm = new FormGroup<Record<string, AbstractControl>>({});
  readonly structuredField = complexField('structured-complex', 'Complex field', [
    field('complex-line', 'Complex line', 'Text', null, 'OPTIONAL'),
    complexField('complex-address', 'Nested address', [
      field('complex-city', 'City', 'Text', null, 'OPTIONAL'),
      field('complex-country', 'Country', 'Text', null, 'OPTIONAL')
    ])
  ]);
  readonly showRequiredStructuredField = new URLSearchParams(window.location.search).has('required-structured-field');
  readonly requiredStructuredForm = new FormGroup<Record<string, AbstractControl>>({});
  readonly requiredStructuredField = complexField('required-complex', 'Required complex field', [
    field('required-line', 'Required line', 'Text')
  ]);
  readonly suppliedDocument = new Map([
    ['body', '<!doctype html><html><head><title>Draft document title</title></head><body>' +
      '<p>Draft document title</p><p>&nbsp;</p><p>Second paragraph</p></body></html>'],
    ['blank', '<!doctype html><html><head><title>Draft document title</title></head><body><p>&nbsp; </p><p><br></p></body></html>'],
    ['head', '<head><title>Draft document title</title></head><body><p>&nbsp;</p></body>'],
    ['title', '<title>Draft document title</title><p>&nbsp;</p>'],
    ['metadata', '<meta charset="utf-8"><title>Draft document title</title><p>&nbsp;</p>'],
    ['fragment', '<p>Draft document title</p><p>Second paragraph</p>']
  ]).get(new URLSearchParams(window.location.search).get('document-rich-text') || '') || '';
  readonly documentPreview = field('document-preview', 'Document preview', 'RichTextArea', this.suppliedDocument, 'READONLY');
  readonly documentNotes = field('document-notes', 'Required document notes', 'RichTextArea', this.suppliedDocument);
  readonly documentNotesForm = new FormGroup<Record<string, AbstractControl>>({});
  readonly showPaletteDispatch = new URLSearchParams(window.location.search).has('palette-dispatch');
  readonly unsupported = field('unsupported', 'Unsupported', 'Unsupported', null, 'READONLY');
  readonly unknownLauncher = Object.assign(field('unknown-launcher', 'Unknown launcher', 'ComponentLauncher', null, 'READONLY'), {
    display_context_parameter: '#ARGUMENT(NotARegisteredLauncher,READONLY)'
  });
  readonly paletteDispatchForm = new FormGroup<Record<string, AbstractControl>>({});
}

@NgModule({
  imports: [BrowserModule, JsonPipe, NgFor, NgIf, ReactiveFormsModule, NoopAnimationsModule, PaletteModule,
    StoreModule.forRoot({}), EffectsModule.forRoot([]), RpxTranslationModule.forRoot({
      baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false })],
  declarations: [ToolkitFieldControlsGallery],
  providers: [provideRouter([], withDisabledInitialNavigation()), provideHttpClient(), SessionStorageService, CaseFieldService],
  bootstrap: [ToolkitFieldControlsGallery]
})
class ToolkitFieldControlsGalleryModule {}

export function startToolkitFieldControlsGallery() {
  return platformBrowser().bootstrapModule(ToolkitFieldControlsGalleryModule);
}
