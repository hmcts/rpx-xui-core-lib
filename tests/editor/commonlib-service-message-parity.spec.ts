import { Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { FeatureToggleService } from '@hmcts/rpx-xui-core-lib/ui/feature-toggle';
import { SafeHtmlModule } from '@hmcts/rpx-xui-core-lib/ui/safe-html';
import {
  ServiceMessageComponent,
  ServiceMessagesComponent,
  ServiceMessages
} from '@hmcts/rpx-xui-core-lib/ui/service-messages';
import { afterEach, describe, expect, it } from 'vitest';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslationPipe implements PipeTransform {
  transform(value: string): string { return value; }
}

describe('CommonLib service-message date-window parity', () => {
  let fixture: ComponentFixture<ServiceMessagesComponent> | undefined;

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  async function renderMessages(userRoles: string[] = ['caseworker']) {
    const messages = new Subject<ServiceMessages[]>();
    const featureToggle = { getValue: () => messages };

    await TestBed.configureTestingModule({
      declarations: [ServiceMessagesComponent, ServiceMessageComponent, TranslationPipe],
      imports: [SafeHtmlModule],
      providers: [{ provide: FeatureToggleService, useValue: featureToggle }]
    }).compileComponents();

    fixture = TestBed.createComponent(ServiceMessagesComponent);
    fixture.componentRef.setInput('userRoles', userRoles);
    fixture.componentInstance.featureToggleKey = 'service-message-parity';
    fixture.componentInstance.serviceMessageCookie = 'core-commonlib-parity-hidden';
    fixture.detectChanges();

    return { messages, fixture };
  }

  it('Core service-message lifecycle refilters current messages when roles change without a flag update', async () => {
    const { messages, fixture: rendered } = await renderMessages([]);
    const host = rendered.nativeElement as HTMLElement;
    const banners = () => Array.from(host.querySelectorAll('xuilib-service-message'));
    const headings = () => banners().map(banner => banner.querySelector('h2')?.textContent?.trim());

    const sourceMessages: ServiceMessages[] = [
      { index: 1, roles: '^caseworker$', message_en: 'Caseworker notice', message_cy: '' },
      { index: 1, roles: '^manager$', message_en: 'Manager notice', message_cy: '' }
    ];
    const firstTrackKey = rendered.componentInstance.trackMessage(sourceMessages[0]);
    expect(rendered.componentInstance.trackMessage(sourceMessages[0])).toBe(firstTrackKey);
    expect(rendered.componentInstance.trackMessage(sourceMessages[1])).not.toBe(firstTrackKey);
    messages.next(sourceMessages);
    await rendered.whenStable();
    rendered.detectChanges();
    expect(headings()).toEqual([]);

    rendered.componentRef.setInput('userRoles', ['caseworker']);
    rendered.detectChanges();
    expect(headings()).toEqual(['Caseworker notice']);

    rendered.componentRef.setInput('userRoles', ['caseworker', 'manager']);
    rendered.detectChanges();
    expect(headings()).toEqual(['Caseworker notice', 'Manager notice']);
    const managerBanner = banners()[1];

    rendered.componentRef.setInput('userRoles', ['manager']);
    rendered.detectChanges();
    expect(headings()).toEqual(['Manager notice']);
    expect(banners()[0]).toBe(managerBanner);

    rendered.componentRef.setInput('userRoles', []);
    rendered.detectChanges();
    expect(headings()).toEqual([]);
  });

  it('does not render a message when its start is later than its end and exposes the warning', async () => {
    const { messages, fixture: rendered } = await renderMessages();
    const now = Date.now();
    messages.next([{
      index: 27,
      roles: 'caseworker',
      message_en: 'Invalid range',
      message_cy: '',
      begin: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
      end: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString()
    }]);
    rendered.changeDetectorRef.markForCheck();
    await rendered.whenStable();
    rendered.detectChanges();

    expect(rendered.componentInstance.isBannerError).toBe(true);
    expect(rendered.nativeElement.querySelector('xuilib-service-message')).toBeNull();
    expect(rendered.nativeElement.querySelector('.hmcts-banner__message p')?.textContent)
      .toBe('The start date is greater than the end date. Message index: 27');
  });

  it('does not render a message with a malformed end date and exposes the warning', async () => {
    const { messages, fixture: rendered } = await renderMessages();
    messages.next([{
      index: 29,
      roles: 'caseworker',
      message_en: 'Malformed end date',
      message_cy: '',
      begin: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      end: 'not-a-date'
    }]);
    rendered.changeDetectorRef.markForCheck();
    await rendered.whenStable();
    rendered.detectChanges();

    expect(rendered.componentInstance.isBannerError).toBe(true);
    expect(rendered.nativeElement.querySelector('xuilib-service-message')).toBeNull();
    expect(rendered.nativeElement.querySelector('.hmcts-banner__message p')?.textContent)
      .toBe('Invalid end date. Message index: 29');
  });

  it('does not render a message with a malformed start date and exposes the warning', async () => {
    const { messages, fixture: rendered } = await renderMessages();
    messages.next([{
      index: 10,
      roles: 'caseworker',
      message_en: 'Malformed start or end date',
      message_cy: 'Incorrect date',
      begin: '2024-04-25 T00:00:00',
      end: '2024-04-24T00:00:00'
    }]);
    rendered.changeDetectorRef.markForCheck();
    await rendered.whenStable();
    rendered.detectChanges();

    expect(rendered.componentInstance.isBannerError).toBe(true);
    expect(rendered.componentInstance.bannerErrorMsgs).toEqual([{
      message: 'Invalid start date. Message index: 10',
      index: 10
    }]);
    expect(rendered.nativeElement.querySelector('xuilib-service-message')).toBeNull();
    expect(rendered.nativeElement.querySelector('.hmcts-banner__message p')?.textContent)
      .toBe('Invalid start date. Message index: 10');
  });

  it('renders a message inside a valid neighboring date window without a date warning', async () => {
    const { messages, fixture: rendered } = await renderMessages();
    const now = Date.now();
    messages.next([{
      index: 28,
      roles: 'caseworker',
      message_en: 'Current notice',
      message_cy: '',
      begin: new Date(now - 24 * 60 * 60 * 1000).toISOString(),
      end: new Date(now + 24 * 60 * 60 * 1000).toISOString()
    }]);
    rendered.changeDetectorRef.markForCheck();
    await rendered.whenStable();
    rendered.detectChanges();

    expect(rendered.componentInstance.isBannerError).toBe(false);
    expect(rendered.nativeElement.querySelector('xuilib-service-message h2')?.textContent)
      .toBe('Current notice');
    expect(rendered.nativeElement.querySelector('.hmcts-banner__message p')).toBeNull();
  });

  it('renders messages with no date bounds or either single date bound', async () => {
    const { messages, fixture: rendered } = await renderMessages();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    messages.next([
      { index: 31, roles: 'caseworker', message_en: 'No date bounds', message_cy: '' },
      { index: 32, roles: 'caseworker', message_en: 'End date only', message_cy: '', end: tomorrow },
      { index: 33, roles: 'caseworker', message_en: 'Start date only', message_cy: '', begin: yesterday }
    ]);
    rendered.changeDetectorRef.markForCheck();
    await rendered.whenStable();
    rendered.detectChanges();

    const headings = Array.from(
      rendered.nativeElement.querySelectorAll('xuilib-service-message h2') as NodeListOf<HTMLElement>,
      heading => heading.textContent?.trim()
    );
    expect(headings).toEqual(['No date bounds', 'End date only', 'Start date only']);
    expect(rendered.componentInstance.isBannerError).toBe(false);
    expect(rendered.nativeElement.querySelector('.hmcts-banner__message p')).toBeNull();
  });
});
