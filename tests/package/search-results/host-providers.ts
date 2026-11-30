import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { importProvidersFrom } from '@angular/core';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { AbstractAppConfig, AuthService, HttpErrorService, HttpService, LoadingService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RequestOptionsBuilder, SearchService } from '@hmcts/rpx-xui-core-lib/case/search-results';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

export const hostProviders = [
  provideCoreMarkdown(),
  importProvidersFrom(RpxTranslationModule.forRoot({
    baseUrl: '/fixture/translation',
    debounceTimeMs: 20,
    validity: { days: 1 },
    testMode: false
  })),
  provideHttpClient(withInterceptors([(request, next) => next(request.clone({ setHeaders: { 'X-Search-Host': 'installed' } }))])),
  AuthService,
  HttpService,
  HttpErrorService,
  LoadingService,
  SearchService,
  RequestOptionsBuilder,
  {
    provide: AbstractAppConfig,
    useValue: {
      getApiUrl: () => '/fixture/ccd',
      getCaseDataUrl: () => '/fixture/data',
      getPaginationPageSize: () => 25,
      getActivityUrl: () => '',
      getActivityNexPollRequestMs: () => 1000,
      getActivityRetry: () => 0,
      getActivityBatchCollectionDelayMs: () => 0,
      getActivityMaxRequestPerBatch: () => 30
    }
  }
];
