import { ChangeDetectorRef, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { FirstErrorPipe } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/utils/first-error.pipe';
import { describe, expect, it, vi } from 'vitest';

export const registered = true;

function createPipe() {
  const markForCheck = vi.fn();
  const translation = {
    getTranslation$: vi.fn((key: string) => of(key)),
    getTranslationWithReplacements$: vi.fn((message: string, replacements: { FIELDLABEL: string }) =>
      of(message.replace('%FIELDLABEL%', replacements.FIELDLABEL)))
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [
    FirstErrorPipe,
    { provide: RpxTranslationService, useValue: translation },
    { provide: Injector, useValue: { get: (token: unknown) => token === ChangeDetectorRef ? { markForCheck } : null } }
  ] });
  return { pipe: TestBed.inject(FirstErrorPipe), translation, markForCheck };
}

describe('First error pipe validation message contracts', () => {
  it('returns an empty message when errors are absent or empty', () => {
    const { pipe, translation } = createPipe();
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform({})).toBe('');
    expect(translation.getTranslation$).not.toHaveBeenCalled();
    pipe.ngOnDestroy();
  });

  it.each([
    ['required', true, '%FIELDLABEL% is required'],
    ['pattern', { requiredPattern: '^\\d+$', actualValue: 'x' }, 'The data entered is not valid for %FIELDLABEL%'],
    ['markDownPattern', true, 'The data entered is not valid for %FIELDLABEL%. Link mark up characters are not allowed in this field'],
    ['unsafeRichText', true, 'The data entered is not valid for %FIELDLABEL%. Potentially unsafe HTML content is not allowed in this field'],
    ['minlength', { requiredLength: 3, actualLength: 1 }, '%FIELDLABEL% is below the minimum length'],
    ['maxlength', { requiredLength: 3, actualLength: 4 }, '%FIELDLABEL% exceeds the maximum length']
  ] as const)('translates the %s error using the supplied field label', (key, detail, expectedTemplate) => {
    const { pipe, translation } = createPipe();
    const result = pipe.transform({ [key]: detail }, 'Notes');
    expect(result).toBe(expectedTemplate.replace('%FIELDLABEL%', 'Notes'));
    expect(translation.getTranslation$).toHaveBeenCalledExactlyOnceWith('Notes');
    expect(translation.getTranslationWithReplacements$).toHaveBeenCalledExactlyOnceWith(expectedTemplate, { FIELDLABEL: 'Notes' });
    pipe.ngOnDestroy();
  });

  it('uses the default field label and date-parse message when another error key is first', () => {
    const { pipe, translation } = createPipe();
    const message = 'The date entered is not valid. Please provide a valid date';
    expect(pipe.transform({ other: 'ignored', matDatetimePickerParse: true })).toBe(message);
    expect(translation.getTranslation$).toHaveBeenCalledExactlyOnceWith('Field');
    expect(translation.getTranslationWithReplacements$).toHaveBeenCalledExactlyOnceWith(message, { FIELDLABEL: 'Field' });
    pipe.ngOnDestroy();
  });

  it('translates a date-parse error with the supplied field label', () => {
    const { pipe, translation } = createPipe();
    const message = 'The date entered is not valid. Please provide a valid date';
    expect(pipe.transform({ matDatetimePickerParse: true }, 'Hearing date')).toBe(message);
    expect(translation.getTranslation$).toHaveBeenCalledExactlyOnceWith('Hearing date');
    expect(translation.getTranslationWithReplacements$).toHaveBeenCalledExactlyOnceWith(message, { FIELDLABEL: 'Hearing date' });
    pipe.ngOnDestroy();
  });

  it('uses only the first of two unrecognized validation messages', () => {
    const { pipe, translation } = createPipe();
    expect(pipe.transform({ firstRule: 'First message', secondRule: 'Second message' })).toBe('First message');
    expect(translation.getTranslation$).toHaveBeenCalledExactlyOnceWith('Field');
    expect(translation.getTranslationWithReplacements$).toHaveBeenCalledExactlyOnceWith('First message', { FIELDLABEL: 'Field' });
    pipe.ngOnDestroy();
  });

  it('uses the first unrecognized validation message and defaults omitted or empty labels', () => {
    for (const label of [undefined, ''] as const) {
      const { pipe, translation } = createPipe();
      const message = 'Use the allowed format';
      const actual = label === undefined
        ? pipe.transform({ customRule: message })
        : pipe.transform({ customRule: message }, label);

      expect(actual).toBe(message);
      expect(translation.getTranslation$).toHaveBeenCalledExactlyOnceWith('Field');
      expect(translation.getTranslationWithReplacements$).toHaveBeenCalledExactlyOnceWith(message, { FIELDLABEL: 'Field' });
      pipe.ngOnDestroy();
    }
  });
});
