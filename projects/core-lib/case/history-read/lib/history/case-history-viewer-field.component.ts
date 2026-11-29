import { Component } from '@angular/core';
import { AbstractFieldReadComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';

@Component({
  selector: 'ccd-case-history-viewer-field',
  templateUrl: 'case-history-viewer-field.component.html',
  standalone: false
})
export class CaseHistoryViewerFieldComponent extends AbstractFieldReadComponent {}
