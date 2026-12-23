import { Directive, Input } from '@angular/core';
import { AbstractFormFieldComponent } from '@hmcts/rpx-xui-core-lib/case/notifier';

@Directive()
export abstract class DatetimePickerField extends AbstractFormFieldComponent {
  @Input() public errorDescriptionId: string | null = null;
  @Input() public emptyValue: '' | null = '';
  @Input() public useFieldIdForInput = false;
}
