import { AsyncPipe } from '@angular/common';
import { Component, importProvidersFrom, inject } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RouterModule } from '@angular/router';
import { AlertMessageType, AlertModule } from '@hmcts/rpx-xui-core-lib/case/editor-alert';
import { BodyModule } from '@hmcts/rpx-xui-core-lib/case/editor-body';
import { NotificationBannerConfig, NotificationBannerHeaderClass, NotificationBannerModule, NotificationBannerType } from '@hmcts/rpx-xui-core-lib/case/editor-notification-banner';
import { FootersModule } from '@hmcts/rpx-xui-core-lib/case/editor-footer';
import { AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { HEADER_PROFILE_CACHE, HEADER_PROFILE_NOTIFIER, HeadersModule } from '@hmcts/rpx-xui-core-lib/case/editor-header';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

const headerCleanupCalls: string[] = [];

@Component({
  selector: 'core-test-host',
  imports: [AsyncPipe, BodyModule, AlertModule, NotificationBannerModule, FootersModule, HeadersModule],
  template: `<div id="toolkit-shell-host">
    <cut-header-bar [title]="headerTitle" [username]="username" [isSolicitor]="isSolicitor" (signOutRequest)="signOutAction = 'emitted'"></cut-header-bar>
    <cut-nav-bar [isSolicitor]="isSolicitor">
      <cut-nav-item leftNavLinks label="Case list" link="/cases"></cut-nav-item>
    </cut-nav-bar>
    <cut-phase-bar phaseLabel="Beta" phaseLink="/feedback"></cut-phase-bar>
    <main>
      <h1>Toolkit shell entries</h1>
      <cut-body>
        <section topBody><h2>Top slot</h2></section>
        <section rightBody>Right slot</section>
      </cut-body>
      <cut-alert [type]="alertMessageType.SUCCESS">Profile saved</cut-alert>
      <button type="button" (click)="showCallbackError()">Simulate callback error</button>
      <button type="button" (click)="alerts.clear()">Clear callback error</button>
      @if (alerts.errors | async; as callbackError) {
        <cut-alert [type]="alertMessageType.ERROR" data-testid="callback-error">{{ callbackError.message }}</cut-alert>
      }
      <ccd-notification-banner [notificationBannerConfig]="banner" (linkClicked)="bannerAction = $event"></ccd-notification-banner>
      <output data-testid="banner-action">{{ bannerAction }}</output>
      <button type="button" (click)="isSolicitor = true">Solicitor footer</button>
      <button type="button" (click)="isSolicitor = false">Case-worker footer</button>
    </main>
    <cut-footer-bar [email]="email" [phone]="phone" [workhours]="workhours" [isSolicitor]="isSolicitor">
      <a footerSolsNavLinks href="/solicitor">Solicitor navigation</a>
      <a footerCaseWorkerNavLinks href="/caseworker">Case-worker navigation</a>
    </cut-footer-bar>
    <output data-testid="header-evidence">{{ headerCleanupCalls.join(',') }}|{{ signOutAction }}</output>
  </div>`,
})
class ToolkitShellEntriesGallery {
  readonly alerts = inject(AlertService);
  readonly alertMessageType = AlertMessageType;
  bannerAction = '';
  email = 'help@example.test';
  isSolicitor = false;
  phone = '01234 567890';
  workhours = 'Monday to Friday, 9am to 5pm';
  headerTitle = 'Case service';
  username = 'A. Example';
  signOutAction = '';
  readonly headerCleanupCalls = headerCleanupCalls;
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

  showCallbackError(): void {
    this.alerts.error({ phrase: 'The callback failed. Please try again.' });
  }
}

export function startToolkitShellEntriesGallery() {
  return bootstrapApplication(ToolkitShellEntriesGallery, {
    providers: [importProvidersFrom(
      RouterModule.forRoot([{ path: 'toolkit-shell-entries', component: ToolkitShellEntriesGallery }]),
      RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }),
    ), AlertService,
      { provide: HEADER_PROFILE_CACHE, useValue: { clearProfileCache: () => headerCleanupCalls.push('cache') } },
      { provide: HEADER_PROFILE_NOTIFIER, useValue: { clearProfile: () => headerCleanupCalls.push('notifier') } },
    ],
  });
}
