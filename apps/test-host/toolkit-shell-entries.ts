import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RouterModule } from '@angular/router';
import { AlertMessageType, AlertModule } from '@hmcts/rpx-xui-core-lib/case/editor-alert';
import { BodyModule } from '@hmcts/rpx-xui-core-lib/case/editor-body';
import { NotificationBannerConfig, NotificationBannerHeaderClass, NotificationBannerModule, NotificationBannerType } from '@hmcts/rpx-xui-core-lib/case/editor-notification-banner';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

@Component({
  selector: 'core-test-host',
  imports: [BodyModule, AlertModule, NotificationBannerModule],
  template: `<div id="toolkit-shell-host">
    <main>
      <h1>Toolkit shell entries</h1>
      <cut-body>
        <section topBody><h2>Top slot</h2></section>
        <section rightBody>Right slot</section>
      </cut-body>
      <cut-alert [type]="alertMessageType.SUCCESS">Profile saved</cut-alert>
      <ccd-notification-banner [notificationBannerConfig]="banner" (linkClicked)="bannerAction = $event"></ccd-notification-banner>
      <output data-testid="banner-action">{{ bannerAction }}</output>
    </main>
  </div>`,
})
class ToolkitShellEntriesGallery {
  readonly alertMessageType = AlertMessageType;
  bannerAction = '';
  readonly banner: NotificationBannerConfig = {
    bannerType: NotificationBannerType.INFORMATION,
    headingText: 'Profile update',
    description: 'Your profile is ready.',
    showLink: true,
    linkText: 'View profile',
    triggerOutputEvent: true,
    triggerOutputEventText: 'profile-view',
    headerClass: NotificationBannerHeaderClass.INFORMATION,
  };
}

export function startToolkitShellEntriesGallery() {
  return bootstrapApplication(ToolkitShellEntriesGallery, {
    providers: [importProvidersFrom(
      RouterModule.forRoot([{ path: 'toolkit-shell-entries', component: ToolkitShellEntriesGallery }]),
      RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }),
    )],
  });
}
