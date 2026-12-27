import { Component, inject, Input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DateFormatter } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DateInputModule } from '@hmcts/rpx-xui-core-lib/case/editor-date';

@Component({
  imports: [DateInputModule, ReactiveFormsModule],
  template: `<h2>Date page</h2><cut-date-input id="date" [mandatory]="true" [isDateTime]="false" [isInvalid]="false" [formControl]="date" /><p data-testid="date-value">{{date.value}}</p><output data-testid="formatted-date">{{dateFormatter.transform('2024-02-29', undefined, 'dd MMM yyyy')}}</output>`,
})
export class DatePage {
  @Input() date = new FormControl('');
  readonly dateFormatter = inject(DateFormatter);
}
