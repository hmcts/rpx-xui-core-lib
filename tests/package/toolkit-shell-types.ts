import { Alert, AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { ErrorNotifierService, FocusService, NavigationNotifierService, NavigationOrigin } from '@hmcts/rpx-xui-core-lib/case/feedback/state';
import type { AlertLevel, AlertStatusParams } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { QueryQualificationModule, QualifyingQuestionOptionsComponent, QualifyingQuestionDetailComponent, QualifyingQuestionService, QualifyingQuestionsErrorMessage } from '@hmcts/rpx-xui-core-lib/case/query-qualification';
import type { CaseTypeQualifyingQuestions, QualifyingQuestion } from '@hmcts/rpx-xui-core-lib/case/query-qualification';
import { AlertComponent, AlertIconClassPipe, AlertMessageType, AlertModule } from '@hmcts/rpx-xui-core-lib/case/editor-alert';
import { BodyComponent, BodyModule } from '@hmcts/rpx-xui-core-lib/case/editor-body';
import { NotificationBannerComponent, NotificationBannerConfig, NotificationBannerHeaderClass, NotificationBannerModule, NotificationBannerType } from '@hmcts/rpx-xui-core-lib/case/editor-notification-banner';
import { FooterComponent, FootersModule } from '@hmcts/rpx-xui-core-lib/case/editor-footer';
import { HEADER_PROFILE_CACHE, HEADER_PROFILE_NOTIFIER, HeaderBarComponent, HeadersModule, NavigationComponent, NavigationItemComponent, PhaseComponent } from '@hmcts/rpx-xui-core-lib/case/editor-header';

const notification: NotificationBannerConfig = {
  bannerType: NotificationBannerType.INFORMATION,
  headingText: 'Notice',
  description: 'Details',
  showLink: false,
  headerClass: NotificationBannerHeaderClass.INFORMATION,
};

const level: AlertLevel = 'warning';
const status: AlertStatusParams = { phrase: 'Check the details', preserve: true };
const question: QualifyingQuestion = { name: 'Urgent query', markdown: 'Check the details', markdown_cy: 'Manylion', url: '/query' };
const questions: CaseTypeQualifyingQuestions = { Civil: [question] };

const publicEntries = [
  Alert, AlertService, ErrorNotifierService, FocusService, NavigationNotifierService, NavigationOrigin, level, status,
  QueryQualificationModule, QualifyingQuestionOptionsComponent, QualifyingQuestionDetailComponent,
  QualifyingQuestionService, QualifyingQuestionsErrorMessage, questions,
  BodyComponent, BodyModule,
  AlertComponent, AlertIconClassPipe, AlertMessageType, AlertModule,
  NotificationBannerComponent, NotificationBannerModule, notification,
  FooterComponent, FootersModule,
  HeaderBarComponent, HeadersModule, NavigationComponent, NavigationItemComponent, PhaseComponent,
  HEADER_PROFILE_CACHE, HEADER_PROFILE_NOTIFIER,
];

export { publicEntries };
