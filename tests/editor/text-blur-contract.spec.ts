import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PaletteUtilsModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { WriteTextFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/text/write-text-field.component';

describe('Text writer blur submission', () => {
  for (const [value, expected] of [['  AB12 3CD  ', 'AB12 3CD'], ['AB12 3CD', 'AB12 3CD'], [null, null], ['   ', '']] as const) {
    it(`keeps rendered text and the caller-owned submitted value consistent for ${JSON.stringify(value)}`, async () => {
      await TestBed.configureTestingModule({
        imports: [CommonModule, ReactiveFormsModule, PaletteUtilsModule, RpxTranslationPipeModule],
        declarations: [WriteTextFieldComponent],
        providers: [{ provide: RpxTranslationService, useValue: {
          language: 'en', language$: of('en'), getTranslation$: (label: string) => of(label),
          getTranslationWithReplacements$: (label: string) => of(label)
        } }]
      }).compileComponents();
      const control = new FormControl<string | null>(value, [Validators.pattern(/^[A-Z]{2}\d{2} \d[A-Z]{2}$/), ...(value === null ? [] : [Validators.required])]);
      const form = new FormGroup({ reference: control });
      const fixture = TestBed.createComponent(WriteTextFieldComponent);
      Object.assign(fixture.componentInstance, { formGroup: form, caseField: Object.assign(new CaseField(), {
        id: 'reference', label: 'Reference', value, display_context: value === null ? 'OPTIONAL' : 'MANDATORY', field_type: { id: 'Text', type: 'Text' }
      }) });
      document.body.appendChild(fixture.nativeElement);
      fixture.detectChanges();
      await fixture.whenStable();
      const changed = vi.fn();
      const subscription = control.valueChanges.subscribe(changed);
      try {
        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        expect(input.value).toBe(value ?? '');
        input.focus();
        input.blur();
        fixture.detectChanges();
        await fixture.whenStable();
        expect(input.value).toBe(expected ?? '');
        expect(fixture.componentInstance.textControl).toBe(control);
        expect(control.value).toBe(expected);
        expect(form.getRawValue()).toEqual({ reference: expected });
        expect(control.valid).toBe(expected !== '');
        if (expected === '') expect(control.errors).toEqual({ required: true });
        if (value === expected) expect(changed).not.toHaveBeenCalled();
        else expect(changed).toHaveBeenCalledExactlyOnceWith(expected);
      } finally { subscription.unsubscribe(); fixture.destroy(); }
    });
  }
});
