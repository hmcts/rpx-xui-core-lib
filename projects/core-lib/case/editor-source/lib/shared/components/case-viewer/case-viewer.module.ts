import { CommonModule } from '@angular/common';
import { NgModule, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterModule } from '@angular/router';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { AlertModule } from '@hmcts/rpx-xui-core-lib/case/editor-alert';
import { BannersModule } from '../../../components/banners/banners.module';
import { ConditionalShowModule, LabelSubstitutorModule } from '../../directives';
import { CaseReferencePipe } from '../../pipes';
import { ActivityPollingService, ActivityService } from '@hmcts/rpx-xui-core-lib/case/activity';
import { DraftService, ErrorNotifierService, HttpService, NavigationNotifierService, OrderService } from '../../services';
import { ActivityModule } from '@hmcts/rpx-xui-core-lib/case/activity';
import { CaseEditorModule } from '../case-editor/case-editor.module';
import { CaseNotifier } from '../case-editor/services/case.notifier';
import { ConvertHrefToRouterService } from '../case-editor/services/convert-href-to-router.service';
import { CaseHeaderModule } from '../case-header';
import { CaseHistoryModule } from '../case-history';
import { EventMessageModule } from '../error-message/error-message.module';
import { ErrorsModule } from '../error/errors.module';
import { EventStartModule } from '../event-start/event-start.module';
import { EventTriggerModule } from '../event-trigger';
import { LoadingSpinnerModule } from '../loading-spinner/loading-spinner.module';
import { CoreAlertServiceModule } from '../../services/alert/alert-service.module';
import { PaletteModule } from '../palette';
import { CaseBasicAccessViewComponent } from './case-basic-access-view';
import { CaseChallengedAccessRequestComponent } from './case-challenged-access-request/case-challenged-access-request.component';
import { CaseChallengedAccessSuccessComponent } from './case-challenged-access-success/case-challenged-access-success.component';
import { CaseEventTriggerComponent } from './case-event-trigger';
import { CaseFullAccessViewComponent } from './case-full-access-view/case-full-access-view.component';
import { CaseReviewSpecificAccessRejectComponent } from './case-review-specific-access-reject';
import { CaseReviewSpecificAccessRequestComponent } from './case-review-specific-access-request/case-review-specific-access-request.component';
import { CaseSpecificAccessRequestComponent } from './case-specific-access-request/case-specific-access-request.component';
import { CaseSpecificAccessSuccessComponent } from './case-specific-access-success/case-specific-access-success.component';
import { CaseViewComponent } from './case-view';
import { CaseViewerComponent } from './case-viewer.component';
import { CasePrinterComponent, PrintUrlPipe } from './printer';
import { CaseResolver, EventTriggerResolver } from './services';

@NgModule({
  imports: [
    CommonModule,
    CoreAlertServiceModule,
    RouterModule,
    ErrorsModule,
    ActivityModule,
    CaseHeaderModule,
    EventStartModule,
    EventTriggerModule,
    PaletteModule,
    CaseEditorModule,
    ConditionalShowModule,
    CaseHistoryModule,
    MatTabsModule,
    ReactiveFormsModule,
    AlertModule,
    LabelSubstitutorModule,
    RpxTranslationModule.forChild(),
    BannersModule,
    LabelSubstitutorModule,
    LoadingSpinnerModule,
    EventMessageModule
  ],
  declarations: [
    CaseEventTriggerComponent,
    CasePrinterComponent,
    CaseViewerComponent,
    CaseFullAccessViewComponent,
    CaseViewComponent,
    CaseBasicAccessViewComponent,
    PrintUrlPipe,
    CaseChallengedAccessRequestComponent,
    CaseSpecificAccessRequestComponent,
    CaseReviewSpecificAccessRequestComponent,
    CaseChallengedAccessSuccessComponent,
    CaseSpecificAccessSuccessComponent,
    CaseReviewSpecificAccessRejectComponent
  ],
  exports: [
    CaseViewerComponent,
    CaseViewComponent
  ],
  providers: [
    CaseNotifier,
    ConvertHrefToRouterService,
    NavigationNotifierService,
    CaseReferencePipe,
    EventTriggerResolver,
    ActivityService,
    ActivityPollingService,
    OrderService,
    DraftService,
    HttpService,
    CaseResolver,
    ErrorNotifierService
  ],
  schemas: [CUSTOM_ELEMENTS_SCHEMA]
})
export class CaseViewerModule {
}
