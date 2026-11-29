import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RouterModule } from '@angular/router';
import { AlertMessageType, AlertModule } from '@hmcts/rpx-xui-core-lib/case/editor-alert';
import { BodyModule } from '@hmcts/rpx-xui-core-lib/case/editor-body';
import { NotificationBannerConfig, NotificationBannerHeaderClass, NotificationBannerModule, NotificationBannerType } from '@hmcts/rpx-xui-core-lib/case/editor-notification-banner';
import { FootersModule } from '@hmcts/rpx-xui-core-lib/case/editor-footer';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

@Component({
  selector: 'core-test-host',
  imports: [BodyModule, AlertModule, NotificationBannerModule, FootersModule],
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
      <button type="button" (click)="isSolicitor = true">Solicitor footer</button>
      <button type="button" (click)="isSolicitor = false">Case-worker footer</button>
    </main>
    <cut-footer-bar [email]="email" [phone]="phone" [workhours]="workhours" [isSolicitor]="isSolicitor">
      <a footerSolsNavLinks href="/solicitor">Solicitor navigation</a>
      <a footerCaseWorkerNavLinks href="/caseworker">Case-worker navigation</a>
    </cut-footer-bar>
  </div>`,
})
class ToolkitShellEntriesGallery {
  readonly alertMessageType = AlertMessageType;
  bannerAction = '';
  email = 'help@example.test';
  isSolicitor = false;
  phone = '01234 567890';
  workhours = 'Monday to Friday, 9am to 5pm';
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
