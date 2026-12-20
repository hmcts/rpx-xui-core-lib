import { Pipe, PipeTransform } from '@angular/core';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RpxTranslatePipe } from '@hmcts/rpx-xui-core-lib/i18n';

@Pipe({
  name: 'coreDateTimeFieldLabel',
  pure: false,
  standalone: false
})
export class CoreDateTimeFieldLabelPipe implements PipeTransform {
  constructor(private readonly translationPipe: RpxTranslatePipe) {}

  public transform(field: CaseField): string {
    if (!field || !field.label) {
      return '';
    }

    const label = field.isTranslated ? field.label : this.translationPipe.transform(field.label);
    if (!field.display_context) {
      return label;
    }

    return label + (field.display_context.toUpperCase() === 'OPTIONAL'
      ? ` (${this.translationPipe.transform('Optional')})`
      : '');
  }
}
