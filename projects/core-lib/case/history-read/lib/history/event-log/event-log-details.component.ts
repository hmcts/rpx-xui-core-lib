import { Component, Input } from '@angular/core';
import { CaseViewEvent } from '@hmcts/rpx-xui-core-lib/case/notifier';

@Component({
  selector: 'ccd-event-log-details',
  templateUrl: './event-log-details.component.html',
  styleUrls: ['./event-log-details.scss'],
  standalone: false
})
export class EventLogDetailsComponent {
  @Input()
  public event: CaseViewEvent;
}
