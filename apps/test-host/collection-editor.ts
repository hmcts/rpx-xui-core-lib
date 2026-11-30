import { JsonPipe } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { Component, NgModule } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { CaseField, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService, PaletteModule, Profile, ProfileNotifier } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldTypeSanitiser, FormValueService, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

const choices = () => [{ code: 'a', label: 'Alpha' }, { code: 'b', label: 'Beta' }];
function textField(id: string, label: string): CaseField {
  return Object.assign(new CaseField(), { id, label, display_context: 'OPTIONAL',
    field_type: { id: 'Text', type: 'Text' } });
}
function collection(id: string, label: string, simple = false): CaseField {
  const choice = Object.assign(new CaseField(), { id: 'choice', label: 'Choice', display_context: 'OPTIONAL',
    field_type: { id: 'DynamicList', type: 'DynamicList' }, list_items: choices() });
  return Object.assign(new CaseField(), { id, label, display_context: 'OPTIONAL',
    display_context_parameter: 'COLLECTION(allowInsert,allowDelete)',
    acls: [{ role: 'editor', create: true, read: true, update: true, delete: true }],
    field_type: { id: 'Collection', type: 'Collection', collection_field_type: simple
      ? { id: 'Text', type: 'Text' }
      : { id: 'Person', type: 'Complex', complex_fields: [textField('name', 'Name'), choice] } },
    value: simple
      ? [{ id: 'note-a', value: 'First note' }, { id: 'note-b', value: 'Second note' }, { id: 'note-c', value: 'Trydydd nodyn' }]
      : [{ id: 'person-a', value: { name: 'Alex', choice: 'a' } },
        { id: 'person-b', value: { name: 'Sam', choice: 'b' } },
        { id: 'person-c', value: { name: 'Ceri', choice: 'a' } }] });
}

@Component({
  selector: 'core-test-host',
  standalone: false,
  template: `<main>
    <h1>Collection editing</h1>
    <p>Real Core collection writers use fictional saved rows. Submission shows the serialized form and sends no case.</p>
    <form [formGroup]="form" (ngSubmit)="submit()">
      <label for="collection-safe-note">Unrelated note</label>
      <input id="collection-safe-note" type="text" formControlName="safe" />
      <section aria-labelledby="complex-collection-heading">
        <h2 id="complex-collection-heading">People collection</h2>
        <ccd-field-write [caseField]="people" [caseFields]="fields" [formGroup]="form" idPrefix="section_2_" />
      </section>
      <section aria-labelledby="simple-collection-heading">
        <h2 id="simple-collection-heading">Notes collection</h2>
        <ccd-field-write [caseField]="notes" [caseFields]="fields" [formGroup]="form" idPrefix="section_2_" />
      </section>
      <button type="submit">Show submission</button>
    </form>
    <h2>Submission payload</h2>
    <pre data-testid="collection-submission">{{ submission | json }}</pre>
  </main>`
})
class CollectionEditorGallery {
  readonly people = collection('people', 'Person');
  readonly notes = collection('notes', 'Note', true);
  readonly fields = [this.people, this.notes, textField('safe', 'Unrelated note')];
  readonly form = new FormGroup({ safe: new FormControl('Keep this note') });
  submission: object | null = null;

  constructor(profile: ProfileNotifier) {
    profile.announceProfile(Object.assign(new Profile(), { user: { idam: { roles: ['editor'] } } }));
  }

  submit(): void {
    const service = new FormValueService(new FieldTypeSanitiser());
    const payload = { data: service.sanitise(structuredClone(this.form.getRawValue())) };
    service.sanitiseDynamicLists(this.fields, payload);
    service.clearNonCaseFields(payload.data, this.fields);
    this.submission = payload.data;
  }
}

@NgModule({
  imports: [BrowserModule, JsonPipe, ReactiveFormsModule, NoopAnimationsModule,
    PaletteModule, StoreModule.forRoot({}), EffectsModule.forRoot([]),
    RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false })],
  declarations: [CollectionEditorGallery],
  providers: [provideRouter([], withDisabledInitialNavigation()), provideHttpClient(), provideCoreMarkdown(),
    SessionStorageService, CaseFieldService, ProfileNotifier],
  bootstrap: [CollectionEditorGallery]
})
class CollectionEditorGalleryModule {}

export function startCollectionEditorGallery() {
  return platformBrowser().bootstrapModule(CollectionEditorGalleryModule);
}
