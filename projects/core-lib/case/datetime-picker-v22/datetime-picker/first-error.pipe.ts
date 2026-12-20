import { AsyncPipe } from '@angular/common';
import { ChangeDetectorRef, Injector, OnDestroy, Pipe, PipeTransform } from '@angular/core';
import { ValidationErrors } from '@angular/forms';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { switchMap } from 'rxjs/operators';

/**
 * Uses the same first-error ordering and fallback messages as the editor-source
 * FirstErrorPipe. Date minimum/maximum errors are rendered by the picker itself.
 */
export function resolveCoreDateTimeFirstError(errors: ValidationErrors | null): string | null {
  if (!errors) {
    return null;
  }

  const firstKey = Object.keys(errors)[0];
  if (!firstKey) {
    return null;
  }

  if (firstKey === 'required') return '%FIELDLABEL% is required';
  if (firstKey === 'pattern') return 'The data entered is not valid for %FIELDLABEL%';
  if (firstKey === 'markDownPattern') return 'The data entered is not valid for %FIELDLABEL%. Link mark up characters are not allowed in this field';
  if (firstKey === 'unsafeRichText') return 'The data entered is not valid for %FIELDLABEL%. Potentially unsafe HTML content is not allowed in this field';
  if (firstKey === 'minlength') return '%FIELDLABEL% is below the minimum length';
  if (firstKey === 'maxlength') return '%FIELDLABEL% exceeds the maximum length';
  if (Object.prototype.hasOwnProperty.call(errors, 'matDatetimePickerParse')) {
    return 'The date entered is not valid. Please provide a valid date';
  }

  return errors[firstKey];
}

@Pipe({ name: 'coreDateTimeFirstError', pure: false, standalone: false })
export class CoreDateTimeFirstErrorPipe implements PipeTransform, OnDestroy {
  private readonly asyncPipe: AsyncPipe;

  constructor(
    private readonly translationService: RpxTranslationService,
    private readonly injector: Injector
  ) {
    this.asyncPipe = new AsyncPipe(this.injector.get(ChangeDetectorRef));
  }

  public transform(errors: ValidationErrors | null, fieldLabel?: string): string {
    const label = fieldLabel || 'Field';
    const errorMessage = resolveCoreDateTimeFirstError(errors);
    if (!errorMessage) return '';

    const translation = this.translationService.getTranslation$(label).pipe(
      switchMap(translatedLabel => this.translationService.getTranslationWithReplacements$(errorMessage, { FIELDLABEL: translatedLabel }))
    );
    return this.asyncPipe.transform(translation);
  }

  public ngOnDestroy(): void {
    this.asyncPipe.ngOnDestroy();
  }
}
