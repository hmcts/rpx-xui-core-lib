import { CommonModule } from '@angular/common';
import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';

@Component({
  selector: 'translation-comparison',
  standalone: true,
  imports: [CommonModule, RpxTranslationModule],
  templateUrl: './translation-host.html'
})
class CoreTranslationHost {
  constructor(readonly translation: RpxTranslationService) {}
}

void bootstrapApplication(CoreTranslationHost, {
  providers: [importProvidersFrom(RpxTranslationModule.forRoot({
    baseUrl: '/translations',
    debounceTimeMs: 0,
    validity: { days: 1 },
    testMode: true
  }))]
});
