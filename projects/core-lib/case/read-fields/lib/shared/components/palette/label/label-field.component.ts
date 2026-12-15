import { Component, Input } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';

@Component({
  selector: 'ccd-label-field',
  templateUrl: './label-field.html',
  standalone: false
})
export class LabelFieldComponent {
  @Input()
  public caseField: CaseField;

  @Input()
  public caseFields: CaseField[] = [];

  @Input()
  public formGroup?: FormGroup;

  @Input()
  public labelCanBeTranslated = false;

}
