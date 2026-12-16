import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { PaletteUtilsModule, WriteCaseLinkFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';

export const registered = true;

describe('Case link validation migration contract', () => {
  it('accepts formatted sixteen-digit references and rejects invalid values', () => {
    const component = new WriteCaseLinkFieldComponent();
    const validator = component['caseReferenceValidator']();
    expect(validator(new FormControl('1234 5678 9012 3456'))).toBeNull();
    expect(validator(new FormControl('1234'))).toEqual({ error: 'Please use a valid 16 Digit Case Reference' });
    const empty = new FormControl('');
    empty.markAsTouched();
    expect(validator(empty)).toEqual({ error: 'Please use a valid 16 Digit Case Reference' });
  });
});

@Component({
  standalone: false,
  template: '<ccd-write-case-link-field [caseField]="field" [formGroup]="form" />'
})
class MandatoryCaseLinkHost {
  readonly form = new FormGroup({});
  readonly field = Object.assign(new CaseField(), {
    id: 'writer-link',
    label: 'Related case reference',
    display_context: 'MANDATORY',
    value: null,
    field_type: {
      id: 'CaseLink',
      type: 'Complex',
      complex_fields: [Object.assign(new CaseField(), {
        id: 'CaseReference', label: 'CaseReference', display_context: 'OPTIONAL', value: null,
        field_type: { id: 'Text', type: 'Text' }
      })]
    }
  });
}

describe('Case link rendered initialization', () => {
  it('mounts a mandatory empty CaseLink with its registered control and no initial error', async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, PaletteUtilsModule, RpxTranslationPipeModule],
      declarations: [MandatoryCaseLinkHost, WriteCaseLinkFieldComponent],
      providers: [{ provide: RpxTranslationService, useValue: { getTranslation$: (phrase: string) => of(phrase) } }]
    }).compileComponents();

    const fixture = TestBed.createComponent(MandatoryCaseLinkHost);
    fixture.detectChanges();
    fixture.checkNoChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('input')?.value).toBe('');
    expect(host.querySelector('.error-message')).toBeNull();
    expect(fixture.componentInstance.form.getRawValue()).toEqual({ 'writer-link': { CaseReference: null } });
    expect(fixture.componentInstance.form.valid).toBe(true);
  });
});
