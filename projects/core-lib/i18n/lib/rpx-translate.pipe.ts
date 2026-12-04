import { AsyncPipe } from '@angular/common';
import { ChangeDetectorRef, OnDestroy, Pipe, PipeTransform } from '@angular/core';
import isEqual from 'lodash/isEqual.js';
import { Observable } from 'rxjs';
import { Replacements, RpxTranslationService } from './rpx-translation.service';

@Pipe({
  name: 'rpxTranslate',
  pure: false,
  standalone: false
})
export class RpxTranslatePipe implements PipeTransform, OnDestroy {
  private asyncPipe: AsyncPipe;
  private parameters?: unknown[];
  private translation?: Observable<string>;

  constructor(
    private translationService: RpxTranslationService,
    changeDetectorRef: ChangeDetectorRef
  ) {
    this.asyncPipe = new AsyncPipe(changeDetectorRef);
  }

  public transform<T = string>(value: T, replacements?: Replacements | null, yesOrNoValue?: string, literals?: Replacements): T | null {
    if (value && typeof value === 'string' && value.toString().trim()) {
      const parameters = [value, replacements, yesOrNoValue, literals];
      if (!isEqual(parameters, this.parameters)) {
        this.parameters = [value, replacements ? { ...replacements } : replacements, yesOrNoValue, literals ? { ...literals } : literals];
        let o: Observable<string>;
        if (literals) {
          o = this.translationService.getTranslationWithReplacements$(value, replacements || {}, literals);
        } else if (replacements) {
          o = this.translationService.getTranslationWithReplacements$(value, replacements);
        } else if (yesOrNoValue) {
          o = this.translationService.getTranslationWithYesOrNo$(value, yesOrNoValue);
        } else {
          o = this.translationService.getTranslation$(value);
        }

        this.translation = o;
      }

      const ret = this.asyncPipe.transform<string>(this.translation);
      return ret as unknown as T;
    }

    this.asyncPipe.transform(null);
    this.parameters = undefined;
    this.translation = undefined;
    return null;
  }

  public ngOnDestroy(): void {
    this.asyncPipe.ngOnDestroy();
  }
}
