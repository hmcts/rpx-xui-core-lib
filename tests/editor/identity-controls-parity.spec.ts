import { CommonModule } from '@angular/common';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { PaletteService, PaletteUtilsModule, WriteTextFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseField, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FieldReadModule, PALETTE_REGISTRY, PlaceholderService, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

export const registered = true;

const reference = '1234567890123456';
const formattedReference = '1234-5678-9012-3456';

@Component({
  standalone: false,
  host: { 'data-testid': 'identity-controls' },
  template: `
    <ccd-field-read [caseField]="caseLink" />
    <ccd-field-read [caseField]="readOnlyLabel" />
    <ccd-write-text-field [caseField]="note" [formGroup]="identityForm" />
    <button type="button">After note</button>
    @if (showPayload()) {
      <pre data-testid="identity-mixed-value">{{ identityForm.value | json }}</pre>
    }
  `
})
class IdentityControlsHost {
  readonly caseLink = Object.assign(new CaseField(), {
    id: 'identity-case-link', label: 'Linked case', display_context: 'READONLY',
    field_type: { id: 'CaseLink', type: 'Complex' }, value: { CaseReference: reference }
  });
  readonly readOnlyLabel = Object.assign(new CaseField(), {
    id: 'identity-label', label: 'A read-only label', display_context: 'READONLY',
    field_type: { id: 'Label', type: 'Label' }, value: 'Read-only label'
  });
  readonly note = Object.assign(new CaseField(), {
    id: 'identity-mixed', label: 'Editable note', display_context: 'OPTIONAL',
    field_type: { id: 'Text', type: 'Text' }, value: null
  });
  readonly identityForm = new FormGroup({});
  readonly showPayload = signal(false);
}

describe('Toolkit identity controls public composition', () => {
  it('edits and clears an optional note while retaining the read-only identity controls', async () => {
    await TestBed.configureTestingModule({
      declarations: [IdentityControlsHost, WriteTextFieldComponent],
      imports: [CommonModule, FieldReadModule, PaletteUtilsModule, ReactiveFormsModule, RpxTranslationPipeModule],
      providers: [
        PaletteService, { provide: PALETTE_REGISTRY, useValue: PaletteService },
        provideRouter([]), provideCoreMarkdown(), FieldsUtils, PlaceholderService,
        { provide: RpxTranslationService, useValue: {
          language: 'en',
          language$: of('en'),
          getTranslation$: (value: string) => of(value),
          getTranslationWithReplacements$: (value: string) => of(value)
        } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(IdentityControlsHost);
    const root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    try {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.componentInstance.showPayload.set(true);
      fixture.detectChanges();

      const host = page.getByTestId('identity-controls');
      const link = host.getByRole('link', { name: formattedReference, exact: true });
      const readOnlyLabel = host.getByText('A read-only label', { exact: true });
      const note = host.getByRole('textbox', { name: 'Editable note (Optional)', exact: true });
      const output = host.getByTestId('identity-mixed-value');
      const payload = () => JSON.parse(output.element().textContent ?? 'null');

      await expect.element(link).toBeVisible();
      await expect.element(link).toHaveAttribute('href', '/v2/case/' + reference);
      await expect.element(readOnlyLabel).toBeVisible();
      expect(host.getByRole('textbox', { name: 'A read-only label' }).query()).toBeNull();

      await note.fill('Updated note');
      await expect.poll(payload).toEqual({ 'identity-mixed': 'Updated note' });

      await note.fill('Temporary note');
      await expect.poll(payload).toEqual({ 'identity-mixed': 'Temporary note' });
      await note.clear();
      await userEvent.keyboard('[Tab]');
      await expect.element(host.getByRole('button', { name: 'After note', exact: true })).toHaveFocus();

      await expect.element(note).toHaveValue('');
      await expect.element(note).toHaveClass('ng-valid');
      await expect.poll(payload).toEqual({ 'identity-mixed': '' });
      await expect.element(link).toBeVisible();
      await expect.element(link).toHaveAttribute('href', '/v2/case/' + reference);
      await expect.element(readOnlyLabel).toBeVisible();
    } finally {
      fixture.destroy();
      root.remove();
      TestBed.resetTestingModule();
    }
  });
});
