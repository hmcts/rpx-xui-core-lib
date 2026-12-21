import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { of } from 'rxjs';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { FeatureToggleService } from '@hmcts/rpx-xui-core-lib/ui/feature-toggle';
import { ServiceMessagesModule } from '@hmcts/rpx-xui-core-lib/ui/service-messages';
import type { ServiceMessages } from '@hmcts/rpx-xui-core-lib/ui/service-messages';

const standaloneMessage: ServiceMessages = {
  index: 40,
  roles: '.+',
  message_en: '<strong>Safe English notice</strong> <a aria-label="Read service details" class="safe-link" href="/coverage" rel="help" target="_blank" title="Read service details" id="removed" style="color:red" onclick="void 0">Read service details</a>' +
    '<div class="allowed-tags" aria-label="Allowed English markup"><a href="/details" rel="nofollow">a</a><b>b</b><br><div>d</div><em>e</em>' +
    '<h1>1</h1><h2>2</h2><h3>3</h3><h4>4</h4><h5>5</h5><h6>6</h6><li>i</li><ol><li>o</li></ol>' +
    '<p class="notice" title="Notice" aria-label="Notice content" id="removed" style="color:red">p</p>' +
    '<span>s</span><strong>strong</strong><u>u</u><ul><li>u</li></ul></div>' +
    '<script>void 0</script><a href="javascript:void(0)" onclick="void 0">Unsafe link fixture</a>',
  message_cy: '<em>Hysbysiad Cymraeg</em><div class="allowed-tags" aria-label="Allowed Welsh markup">' +
    '<a href="/details" rel="nofollow">a</a><b>b</b><br><div>d</div><em>e</em><h1>1</h1><h2>2</h2><h3>3</h3>' +
    '<h4>4</h4><h5>5</h5><h6>6</h6><li>i</li><ol><li>o</li></ol><p>p</p><span>s</span>' +
    '<strong>strong</strong><u>u</u><ul><li>u</li></ul></div><script>void 0</script>'
};

@Component({
  selector: 'core-test-host',
  imports: [ServiceMessagesModule],
  template: `<main><h1>Service messages diagnostic</h1>
    @if (!standaloneFixture) {
      <xuilib-service-messages [userRoles]="roles" featureToggleKey="messages" [serviceMessageCookie]="messageCookie" />
    }
    @if (standaloneFixture && standaloneVisible) {
      <xuilib-service-message [key]="standaloneMessage" [message_en]="standaloneMessage.message_en" [message_cy]="standaloneMessage.message_cy" (hideMessage)="onStandaloneHide($event)" />
    }
    @if (standaloneFixture) {
      <output data-testid="hide-events">{{ hideEvents }}</output>
      <output data-testid="hidden-message-key">{{ hiddenMessageKey }}</output>
    }
  </main>`
})
class ServiceMessagesGallery {
  readonly roles: string[];
  readonly messageCookie: string;
  readonly standaloneFixture: boolean;
  readonly standaloneMessage = standaloneMessage;
  standaloneVisible = true;
  hideEvents = 0;
  hiddenMessageKey = 'null';

  constructor() {
    const params = new URLSearchParams(window.location.search);
    const role = params.get('role') ?? 'caseworker';
    this.roles = role === 'none' ? [] : [role];
    this.messageCookie = params.get('set') === 'isolated' ? 'core-test-hidden-isolated' : 'core-test-hidden';
    this.standaloneFixture = params.get('fixture') === 'standalone';
  }

  onStandaloneHide(message: ServiceMessages) {
    this.hiddenMessageKey = JSON.stringify(message);
    this.hideEvents += 1;
    this.standaloneVisible = false;
  }
}

export function startServiceMessagesGallery() {
  const params = new URLSearchParams(window.location.search);
  const set = params.get('set') ?? (params.has('multi') ? 'multi' : 'default');
  const now = '2026-10-13T12:00:00.000Z';
  const fixtures: Record<string, ServiceMessages[]> = {
    default: [{ index: 1, roles: 'caseworker', message_en: 'Service notice <strong>available</strong><img src="x" alt="" onerror="window.serviceMessageExecuted=true">', message_cy: '' }],
    multi: [
      { index: 1, roles: 'caseworker', message_en: 'Primary maintenance notice', message_cy: '' },
      { index: 2, roles: 'caseworker', message_en: 'Sibling service notice', message_cy: '' }
    ],
    roles: [
      { index: 1, roles: '^caseworker-divorce$', message_en: 'Divorce service notice', message_cy: '' },
      { index: 2, roles: '^caseworker-probate$', message_en: 'Probate service notice', message_cy: '' },
      { index: 3, roles: '^caseworker-(divorce|probate)$', message_en: 'Shared service notice', message_cy: '' }
    ],
    wildcard: [{ index: 10, roles: '.+', message_en: 'Notice for everyone', message_cy: '' }],
    dates: [
      { index: 20, roles: 'caseworker', message_en: 'Active dated notice', message_cy: '', begin: '2026-10-13T11:00:00Z', end: '2026-10-13T13:00:00Z' },
      { index: 21, roles: 'caseworker', message_en: 'Undated notice', message_cy: '' },
      { index: 22, roles: 'caseworker', message_en: 'No start date notice', message_cy: '', end: '2026-10-13T13:00:00Z' },
      { index: 23, roles: 'caseworker', message_en: 'No end date notice', message_cy: '', begin: '2026-10-13T11:00:00Z' },
      { index: 24, roles: 'caseworker', message_en: 'Starts exactly now', message_cy: '', begin: now },
      { index: 25, roles: 'caseworker', message_en: 'Ends exactly now', message_cy: '', end: now },
      { index: 26, roles: 'caseworker', message_en: 'Future notice', message_cy: '', begin: '2026-10-13T13:00:00Z' },
      { index: 27, roles: 'caseworker', message_en: 'Expired notice', message_cy: '', end: '2026-10-13T11:00:00Z' },
      { index: 28, roles: 'caseworker', message_en: 'Future notice with both dates', message_cy: '', begin: '2026-10-13T13:00:00Z', end: '2026-10-13T14:00:00Z' },
      { index: 29, roles: 'caseworker', message_en: 'Expired notice with both dates', message_cy: '', begin: '2026-10-13T10:00:00Z', end: '2026-10-13T11:00:00Z' }
    ],
    isolated: [{ index: 1, roles: 'caseworker', message_en: 'Primary maintenance notice', message_cy: '' }],
    bilingual: [
      { index: 30, roles: 'caseworker', message_en: 'English <strong>planned maintenance</strong> is available.<script>window.__unsafeEnglish = true</script>', message_cy: 'Mae <strong>gwaith cynnal a chadw</strong> ar gael.<script>window.__unsafeWelsh = true</script>' },
      { index: 31, roles: 'caseworker', message_en: 'English unaffected service message.', message_cy: '' }
    ],
    'invalid-start': [{ index: 30, roles: 'caseworker', message_en: 'Invalid start notice', message_cy: '', begin: 'not-a-date' }],
    'invalid-end': [{ index: 31, roles: 'caseworker', message_en: 'Invalid end notice', message_cy: '', end: 'not-a-date' }],
    inverted: [{ index: 32, roles: 'caseworker', message_en: 'Inverted date notice', message_cy: '', begin: '2026-10-13T13:00:00Z', end: '2026-10-13T11:00:00Z' }]
  };
  const messages = fixtures[set] ?? [];
  return bootstrapApplication(ServiceMessagesGallery, { providers: [
    { provide: FeatureToggleService, useValue: { getValue: () => of(messages) } },
    importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }))
  ] });
}
