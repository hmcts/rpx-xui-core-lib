import { CommonModule } from '@angular/common';
import { Component, ErrorHandler, NgModule, provideZonelessChangeDetection } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialogModule } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService, FieldWriteComponent, FocusElementModule, FormValidatorsService,
  LabelSubstitutorModule, PaletteService, PaletteUtilsModule, ProfileNotifier, RemoveDialogComponent,
  WriteCollectionFieldComponent, WriteTextFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldReadModule, FieldTypeSanitiser, FormValueService, PALETTE_REGISTRY, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject, of } from 'rxjs';
import { expect, it } from 'vitest';

@NgModule({ imports: [CommonModule, ReactiveFormsModule, MatDialogModule, FieldReadModule,
  PaletteUtilsModule, LabelSubstitutorModule, FocusElementModule, RpxTranslationPipeModule],
  declarations: [WriteCollectionFieldComponent, FieldWriteComponent, WriteTextFieldComponent, RemoveDialogComponent],
  exports: [WriteCollectionFieldComponent] })
class CollectionControlsModule {}

@Component({ selector: 'collection-bootstrap-host', standalone: true, imports: [CollectionControlsModule],
  template: '<ccd-write-collection-field [caseField]="field" [formGroup]="form" idPrefix="boot_" />' })
class CollectionBootstrapHost {
  field = Object.assign(new CaseField(), { id: 'items', label: 'Item', display_context: 'OPTIONAL',
    display_context_parameter: 'COLLECTION(allowInsert,allowDelete)', acls: [],
    field_type: { id: 'Collection', type: 'Collection', collection_field_type: { id: 'Text', type: 'Text' } },
    value: [{ id: 'a', value: 'First' }, { id: 'b', value: 'Second' }, { id: 'c', value: 'Trydydd' }] });
  form = new FormGroup({ safe: new FormControl('Cadw’r testun') });
}

it('updates actual public zoneless application DOM and serialized rows after real dialog removal without TestBed or manual ticks', async () => {
  const element = document.createElement('collection-bootstrap-host');
  document.body.appendChild(element);
  const errors: unknown[] = [];
  const app = await bootstrapApplication(CollectionBootstrapHost, { providers: [
    provideZonelessChangeDetection(), provideRouter([]), provideNoopAnimations(), provideCoreMarkdown(),
    FormValidatorsService, CaseFieldService, PaletteService, ProfileNotifier,
    { provide: PALETTE_REGISTRY, useValue: PaletteService },
    { provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } },
    { provide: RpxTranslationService, useValue: { language$: new BehaviorSubject('en'), language: 'en',
      getTranslation$: (value: string) => of(value) } }
  ] });
  try {
    await app.whenStable();
    const rows = () => Array.from(element.querySelectorAll<HTMLElement>('.collection-indicator > .form-group > .form-group'));
    expect(rows()).toHaveLength(3);
    const lastInput = rows()[2].querySelector<HTMLInputElement>('input')!;
    const opener = rows()[1].querySelector<HTMLButtonElement>('button[aria-label^="Remove"]')!;
    opener.focus(); opener.click();
    await app.whenStable();
    const remove = document.querySelector<HTMLButtonElement>('ccd-remove-dialog button[title="Remove"]')!;
    expect(remove).not.toBeNull();
    remove.click();
    await app.whenStable();
    expect(rows()).toHaveLength(2);
    expect(rows()[1].querySelector('input')).toBe(lastInput);
    expect(lastInput.value).toBe('Trydydd');
    const host = app.components[0].instance as CollectionBootstrapHost;
    const payload = new FormValueService(new FieldTypeSanitiser()).sanitise(structuredClone(host.form.getRawValue()));
    expect(payload).toEqual({ safe: 'Cadw’r testun', items: [{ id: 'a', value: 'First' }, { id: 'c', value: 'Trydydd' }] });
    expect(errors).toEqual([]);
  } finally { app.destroy(); element.remove(); }
});
