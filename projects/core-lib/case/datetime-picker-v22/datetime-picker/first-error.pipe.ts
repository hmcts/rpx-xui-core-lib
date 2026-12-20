import { AsyncPipe } from '@angular/common';
import { ChangeDetectorRef, Injector, OnDestroy, Pipe, PipeTransform } from '@angular/core';
import { ValidationErrors } from '@angular/forms';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { switchMap } from 'rxjs/operators';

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
    if (!errors) {
      return '';
    }

    const label = fieldLabel || 'Field';
    const firstKey = Object.keys(errors)[0];
    if (!firstKey) {
      return '';
    }

    let errorMessage: string;
    if (firstKey === 'required') {
      errorMessage = '%FIELDLABEL% is required';
    } else if (firstKey === 'pattern') {
      errorMessage = 'The data entered is not valid for %FIELDLABEL%';
    } else if (firstKey === 'markDownPattern') {
      errorMessage = 'The data entered is not valid for %FIELDLABEL%. Link mark up characters are not allowed in this field';
    } else if (firstKey === 'unsafeRichText') {
      errorMessage = 'The data entered is not valid for %FIELDLABEL%. Potentially unsafe HTML content is not allowed in this field';
    } else if (firstKey === 'minlength') {
      errorMessage = '%FIELDLABEL% is below the minimum length';
    } else if (firstKey === 'maxlength') {
      errorMessage = '%FIELDLABEL% exceeds the maximum length';
    } else if (Object.prototype.hasOwnProperty.call(errors, 'matDatetimePickerParse')) {
      errorMessage = 'The date entered is not valid. Please provide a valid date';
    } else {
      errorMessage = errors[firstKey];
    }

    const translation = this.translationService.getTranslation$(label).pipe(
      switchMap(translatedLabel => this.translationService.getTranslationWithReplacements$(errorMessage, { FIELDLABEL: translatedLabel }))
    );
    return this.asyncPipe.transform(translation);
  }

  public ngOnDestroy(): void {
    this.asyncPipe.ngOnDestroy();
  }
}
