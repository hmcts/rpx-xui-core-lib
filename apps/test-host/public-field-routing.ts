import { provideHttpClient } from '@angular/common/http';
import { Component, NgModule } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { AbstractAppConfig, CaseField, CaseNotifier, CaseView, CasesService, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService, PaletteModule, Profile, ProfileNotifier } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { DocumentManagementService, JurisdictionService, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';

const text = (id: string, label: string, value: unknown = null, displayContext = 'OPTIONAL') =>
  Object.assign(new CaseField(), { id, label, value, display_context: displayContext, field_type: { id: 'Text', type: 'Text' } });

function field(id: string, label: string, type: string, value: unknown, displayContext = 'OPTIONAL', extra: Record<string, unknown> = {}) {
  return Object.assign(new CaseField(), { id, label, value, display_context: displayContext, field_type: { id: type, type, ...extra } });
}

const fields = {
  text: text('field-form', 'Field form', null),
  textRead: text('text-read', 'Read-only field', 'Read-only value', 'READONLY'),
  date: field('date-write', 'Date field', 'Date', null, 'OPTIONAL'),
  fixedList: field('fixed-list', 'Fixed list field', 'FixedList', null, 'OPTIONAL', {
    fixed_list_items: [{ code: 'one', label: 'One', order: 1 }, { code: 'two', label: 'Two', order: 2 }]
  }),
  dynamicList: Object.assign(field('dynamic-list', 'Dynamic list', 'DynamicList', null), {
    list_items: [{ code: 'one', label: 'One' }, { code: 'two', label: 'Two' }]
  }),
  complex: field('structured-fields', 'Structured fields', 'Complex', null, 'OPTIONAL', {
    complex_fields: [text('complex-line', 'Complex line')]
  }),
  collection: Object.assign(field('restricted-collection', 'Restricted collection', 'Collection', [{ id: 'row-1', value: 'Example' }], 'OPTIONAL', {
    collection_field_type: { id: 'Text', type: 'Text' }
  }), { acls: [{ role: 'editor', create: true, read: true, update: true, delete: true }] }),
  document: field('supporting-document', 'Supporting document', 'Document', null, 'OPTIONAL', { regular_expression: 'pdf' }),
  label: field('read-only-label', 'A read-only label', 'Label', 'Read-only label', 'READONLY'),
  caseLink: field('case-link', 'Linked case', 'CaseLink', { CaseReference: '1234567890123456' }, 'READONLY', { type: 'Complex' }),
  orderSummary: field('order-summary', 'Order summary', 'Complex', { Fees: [], PaymentTotal: '0' }, 'READONLY', { id: 'OrderSummary' })
};

const syntheticCaseView = Object.assign(new CaseView(), {
  case_id: 'PUBLIC-FIELD-CASE',
  case_type: {
    id: 'PUBLIC-FIELD', name: 'Public field', description: 'Synthetic public field case',
    jurisdiction: { id: 'PUBLIC-FIELD', name: 'Public field' }
  }
});
const casesService: Pick<CasesService, 'getCaseViewV2'> = {
  getCaseViewV2: () => of(syntheticCaseView)
};

@Component({
  selector: 'core-test-host', standalone: false,
  template: `<main>
    <h1>Public field routing</h1>
    <form [formGroup]="form">
      <section aria-label="Text write"><ccd-field-write [caseField]="fields.text" [formGroup]="form" /></section>
      <section aria-label="Text read"><ccd-field-read [caseField]="fields.textRead" [formGroup]="form" /></section>
      <section aria-label="Date write"><ccd-field-write [caseField]="fields.date" [formGroup]="form" /></section>
      <section aria-label="Fixed list write"><ccd-field-write [caseField]="fields.fixedList" [formGroup]="form" /></section>
      <section aria-label="Dynamic list write"><ccd-field-write [caseField]="fields.dynamicList" [formGroup]="form" /></section>
      <section aria-label="Complex write" data-testid="structured-fields"><ccd-field-write [caseField]="fields.complex" [formGroup]="form" /></section>
      <section aria-label="Collection write" data-testid="restricted-collection"><ccd-field-write [caseField]="fields.collection" [formGroup]="form" /></section>
      <section aria-label="Document write" data-testid="document-control"><ccd-field-write [caseField]="fields.document" [formGroup]="form" /></section>
      <section aria-label="Label read"><ccd-field-read [caseField]="fields.label" /></section>
      <section aria-label="Case link read"><ccd-field-read [caseField]="fields.caseLink" /></section>
      <section aria-label="Order summary read"><ccd-field-read [caseField]="fields.orderSummary" /></section>
    </form>
  </main>`
})
class PublicFieldRoutingGallery {
  readonly fields = fields;
  readonly form = new FormGroup({});

  constructor(profile: ProfileNotifier) {
    profile.announceProfile(Object.assign(new Profile(), { user: { idam: { roles: ['editor'] } } }));
  }
}

@NgModule({
  imports: [BrowserModule, ReactiveFormsModule, NoopAnimationsModule, PaletteModule,
    StoreModule.forRoot({}), EffectsModule.forRoot([]), RpxTranslationModule.forRoot({
      baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false
    })],
  declarations: [PublicFieldRoutingGallery],
  providers: [provideRouter([], withDisabledInitialNavigation()), provideHttpClient(), SessionStorageService,
    CaseFieldService, ProfileNotifier, provideCoreMarkdown(),
    { provide: CaseNotifier, useValue: {} }, { provide: CasesService, useValue: casesService },
    { provide: JurisdictionService, useValue: {} },
    { provide: DocumentManagementService, useValue: { parseCaseInfo: () => null, isDocumentSecureModeEnabled: () => false } },
    { provide: AbstractAppConfig, useValue: { logMessage: () => undefined } }],
  bootstrap: [PublicFieldRoutingGallery]
})
class PublicFieldRoutingGalleryModule {}

export function startPublicFieldRoutingGallery() {
  return platformBrowser().bootstrapModule(PublicFieldRoutingGalleryModule);
}
