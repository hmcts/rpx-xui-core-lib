import { JsonPipe } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { Component, NgModule } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService, PaletteModule, Profile, ProfileNotifier } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

function createCollection(id: string, label: string, displayContextParameter: string): CaseField {
  return Object.assign(new CaseField(), {
    id,
    label,
    display_context: 'OPTIONAL',
    display_context_parameter: displayContextParameter,
    acls: [{ role: 'editor', create: true, read: true, update: true, delete: true }],
    field_type: {
      id: 'Text',
      type: 'Collection',
      collection_field_type: { id: 'Text', type: 'Text' }
    },
    value: [{ id: 'name-1', value: 'Alice' }]
  });
}

@Component({
  selector: 'core-test-host',
  standalone: false,
  template: `<main>
    <h1>Collection permission test gallery</h1>
    <p>Fictional form data exercises the public collection writer without a case service.</p>
    <form [formGroup]="form">
      <section aria-labelledby="editable-collection-heading">
        <h2 id="editable-collection-heading">Editable collection</h2>
        <ccd-field-write data-testid="editable-collection" [caseField]="editable" [formGroup]="form" />
      </section>
      <section aria-labelledby="restricted-collection-heading">
        <h2 id="restricted-collection-heading">Restricted collection</h2>
        <ccd-field-write data-testid="restricted-collection" [caseField]="restricted" [formGroup]="form" />
      </section>
      <button type="button" (click)="showCurrentValues()">Show current values</button>
      <output data-testid="restricted-value">{{ currentRestrictedValue | json }}</output>
      <output data-testid="collection-values">{{ currentFormValue | json }}</output>
    </form>
  </main>`
})
class CollectionPermissionsGallery {
  readonly form = new FormGroup({ safe: new FormControl('Keep this note') });
  readonly editable = createCollection('names', 'Names', '#COLLECTION(allowInsert,allowDelete)');
  readonly restricted = createCollection('restrictedNames', 'Restricted names', this.permissionParameter());
  currentFormValue: Record<string, unknown> | null = null;
  currentRestrictedValue: unknown = null;

  constructor(profile: ProfileNotifier) {
    profile.announceProfile(Object.assign(new Profile(), { user: { idam: { roles: ['editor'] } } }));
  }

  showCurrentValues(): void {
    this.currentFormValue = this.form.value;
    this.currentRestrictedValue = this.form.get(this.restricted.id)?.value;
  }

  private permissionParameter(): string {
    const permission = new URLSearchParams(window.location.search).get('collection-permissions');
    if (permission === 'create') return '#COLLECTION(allowInsert)';
    if (permission === 'delete') return '#COLLECTION(allowDelete)';
    return '#COLLECTION()';
  }
}

@NgModule({
  imports: [BrowserModule, JsonPipe, ReactiveFormsModule, NoopAnimationsModule, PaletteModule,
    StoreModule.forRoot({}), EffectsModule.forRoot([]),
    RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false })],
  declarations: [CollectionPermissionsGallery],
  providers: [provideRouter([], withDisabledInitialNavigation()), provideHttpClient(), provideCoreMarkdown(),
    CaseFieldService, ProfileNotifier],
  bootstrap: [CollectionPermissionsGallery]
})
class CollectionPermissionsGalleryModule {}

export function startCollectionPermissionsGallery() {
  return platformBrowser().bootstrapModule(CollectionPermissionsGalleryModule);
}
