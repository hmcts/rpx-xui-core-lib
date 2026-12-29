import { Component, ContentChild, EventEmitter, Input, Output, TemplateRef } from '@angular/core';
import type {
  WorkbasketApplyEvent,
  WorkbasketDefaults,
  WorkbasketFilterValidationError,
  WorkbasketFilterRendererContext,
  WorkbasketJurisdiction
} from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';

@Component({
  selector: 'rpx-workbasket-filters-v22',
  templateUrl: './workbasket-filters-v22.component.html',
  standalone: false
})
export class WorkbasketFiltersV22Component {
  @ContentChild(TemplateRef)
  private projectedFieldRenderer?: TemplateRef<WorkbasketFilterRendererContext>;

  public get fieldRenderer(): TemplateRef<WorkbasketFilterRendererContext> | null {
    return this.projectedFieldRenderer ?? null;
  }

  @Input() public jurisdictions: WorkbasketJurisdiction[] = [];
  @Input() public defaults?: WorkbasketDefaults;
  @Input() public resultsHeadingId?: string | null;

  @Output() public onApply = new EventEmitter<WorkbasketApplyEvent>();
  @Output() public onReset = new EventEmitter<boolean>();
  @Output() public validationErrors = new EventEmitter<WorkbasketFilterValidationError[]>();
}
