import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { FieldReadModule } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationPipeModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { CaseHistoryViewerFieldComponent } from './lib/history/case-history-viewer-field.component';
import { EventLogDetailsComponent } from './lib/history/event-log/event-log-details.component';
import { EventLogTableComponent } from './lib/history/event-log/event-log-table.component';
import { EventLogComponent } from './lib/history/event-log/event-log.component';

const declarations = [
  CaseHistoryViewerFieldComponent,
  EventLogComponent,
  EventLogDetailsComponent,
  EventLogTableComponent
];

@NgModule({
  imports: [CommonModule, RouterModule, FieldReadModule, RpxTranslationPipeModule],
  declarations,
  exports: declarations
})
export class HistoryReadModule {}
