import { AsyncPipe } from '@angular/common';
import { ChangeDetectorRef, Pipe, PipeTransform } from '@angular/core';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { Observable, Subscribable } from 'rxjs';
import { map } from 'rxjs/operators';
import { FlagType } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { FlagDetail } from '@hmcts/rpx-xui-core-lib/case/notifier';

@Pipe({
  name: 'flagFieldDisplay',
  pure: false,
  standalone: false
})
export class FlagFieldDisplayPipe extends AsyncPipe implements PipeTransform {
  private languageObservables = new Map<string, Observable<string>>();

  constructor(
    private readonly translationService: RpxTranslationService,
    ref: ChangeDetectorRef
  ) {
    super(ref);
  }

  // Preserve the Toolkit overload for callers supplying an explicit type argument.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public transform<T>(obj: null|undefined): null;
  public transform<T>(obj: Observable<T>|Subscribable<T>|PromiseLike<T>|null|undefined): T|null;
  public transform<T = FlagType | FlagDetail>(value: T, fieldName: string): string|null;
  public transform<T = FlagType | FlagDetail>(value: T, fieldName: string = ''): T|string|null {
    const asyncSource = value as (Subscribable<T> & PromiseLike<T>) | null | undefined;
    if (arguments.length === 1 &&
      (asyncSource == null || typeof asyncSource.then === 'function' || typeof asyncSource.subscribe === 'function')) {
      return super.transform(asyncSource);
    }
    if (value !== null && typeof value === 'object' &&
      (Object.hasOwn(value, fieldName) || (fieldName === 'flagUpdateComment' && Object.hasOwn(value, 'flagUpdateComment_cy')))) {
      const fields = value as Record<string, string>;
      // Use a map from FlagType code + fieldName + fieldName_cy to an Observable returned by RpxTranslationService,
      // to keep track of which Observables exist already. This is to avoid problems with the async pipe, caused by a
      // new Observable being created by the pipe() operator every time it is called for the same fieldName
      const languageObservableKey = `${fields['flagCode']}_${fields[fieldName]}_${fields[`${fieldName}_cy`]}`;
      if (!this.languageObservables.has(languageObservableKey)) {
        const o: Observable<string> = this.translationService.language$.pipe(
          map((lang) => lang === 'cy'
            ? fields[`${fieldName}_cy`] || fields[fieldName]
            : fields[fieldName] || fields[`${fieldName}_cy`]
          )
        );
        this.languageObservables.set(languageObservableKey, o);
        return super.transform<string>(o);
      }
      return super.transform<string>(this.languageObservables.get(languageObservableKey));
    }
    return super.transform(null);
  }
}
