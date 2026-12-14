import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CaseField } from '../../domain/definition/case-field.model';
import { FieldsUtils } from '../../services/fields/fields.utils';
import { WorkbasketInput } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import type { WorkbasketFilterValidationError } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';

@Component({
  selector: 'ccd-workbasket-filters',
  templateUrl: './workbasket-filters.component.html',
  standalone: false
})
export class WorkbasketFiltersComponent {
  @Input()
  public resultsHeadingId?: string | null;

  @Input()
  // Preserve the published Toolkit input contract.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public jurisdictions: any;

  @Input()
  // Preserve the published Toolkit input contract.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public defaults: any;

  @Output()
  // Preserve the Toolkit public event contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public onApply: EventEmitter<any> = new EventEmitter();

  @Output()
  // Preserve the Toolkit public event contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public onReset: EventEmitter<any> = new EventEmitter();

  @Output()
  public validationErrors: EventEmitter<WorkbasketFilterValidationError[]> = new EventEmitter();

  private lastInputs: WorkbasketInput[];
  public caseFields: CaseField[] = [];

  public getCaseFields(inputs: WorkbasketInput[]): CaseField[] {
    if (inputs !== this.lastInputs) {
      this.lastInputs = inputs;
      this.caseFields = inputs.map(item => FieldsUtils.convertToCaseField(item.field));
    }
    return this.caseFields;
  }
}
