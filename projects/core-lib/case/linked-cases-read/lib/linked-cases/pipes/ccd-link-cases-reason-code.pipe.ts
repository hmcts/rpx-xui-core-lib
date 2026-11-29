import { Pipe, PipeTransform } from '@angular/core';
import type { LinkReason } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { LinkedCasesService } from '../services/linked-cases.service';

@Pipe({
  name: 'ccdLinkCasesReasonValue',
  standalone: false
})
export class LinkCasesReasonValuePipe implements PipeTransform {

  constructor(private readonly linkedCasesService: LinkedCasesService) {}

  public transform(linkReason: LinkReason): string {
		if (linkReason?.OtherDescription) {
			const reasonCodeMapping = this.linkedCasesService.linkCaseReasons?.find(reason => reason.key === linkReason.Reason);
			return reasonCodeMapping?.value_en === 'Other'
				? `${reasonCodeMapping?.value_en} - ${linkReason.OtherDescription}`
				: reasonCodeMapping?.value_en;
		}
    return this.linkedCasesService.linkCaseReasons?.find(reason => reason.key === linkReason.Reason)?.value_en;
  }
}
