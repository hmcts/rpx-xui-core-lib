import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform } from '@angular/core';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeHtmlModule } from '@hmcts/rpx-xui-core-lib/ui/safe-html';
import { ServiceMessageComponent } from '@hmcts/rpx-xui-core-lib/ui/service-messages';
import type { ServiceMessages } from '@hmcts/rpx-xui-core-lib/ui/service-messages';
import type { TCDocument } from '@hmcts/rpx-xui-core-lib/terms/models';
import { TcDisplayHtmlComponent, TcDisplayPlainComponent, TermsAndConditionsComponent } from '@hmcts/rpx-xui-core-lib/terms/display';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslationPipe implements PipeTransform {
  transform(value: string): string { return value; }
}

describe('CommonLib SafeHtml consumer wiring', () => {
  let serviceFixture: ComponentFixture<ServiceMessageComponent> | undefined;
  let termsFixture: ComponentFixture<TermsAndConditionsComponent> | undefined;

  afterEach(() => {
    serviceFixture?.destroy();
    termsFixture?.destroy();
    serviceFixture = undefined;
    termsFixture = undefined;
    TestBed.resetTestingModule();
  });

  it('renders service messages and HTML terms through the shared SafeHtml directive', async () => {
    await TestBed.configureTestingModule({
      imports: [SafeHtmlModule],
      declarations: [
        ServiceMessageComponent,
        TermsAndConditionsComponent,
        TcDisplayHtmlComponent,
        TcDisplayPlainComponent,
        TranslationPipe
      ]
    }).compileComponents();

    serviceFixture = TestBed.createComponent(ServiceMessageComponent);
    const message: ServiceMessages = {
      index: 1,
      roles: 'caseworker',
      message_en: '<strong>Safe message</strong><a href="/help">Help</a>' +
        '<a href="javascript:alert(1)">Unsafe link</a><script>ignored</script>',
      message_cy: '<em>Neges ddiogel</em><img src="x" onerror="alert(2)">'
    };
    serviceFixture.componentInstance.message_en = message.message_en;
    serviceFixture.componentInstance.message_cy = message.message_cy;
    serviceFixture.componentInstance.key = message;
    serviceFixture.detectChanges();

    termsFixture = TestBed.createComponent(TermsAndConditionsComponent);
    const document: TCDocument = {
      version: 1,
      mimeType: 'text/html',
      content: '<h2>Safe terms</h2><a href="/privacy">Privacy</a>' +
        '<a href="javascript:alert(3)">Unsafe link</a><script>ignored</script>'
    };
    termsFixture.componentInstance.document = document;
    termsFixture.detectChanges();
    await termsFixture.whenStable();
    termsFixture.detectChanges();

    const messageHeadings = serviceFixture.nativeElement.querySelectorAll('h2') as NodeListOf<HTMLElement>;
    expect(messageHeadings[0].querySelector('strong')?.textContent).toBe('Safe message');
    expect(messageHeadings[0].querySelector('a[href="/help"]')?.textContent).toBe('Help');
    expect(messageHeadings[0].querySelector('a[href^="javascript:"]')).toBeNull();
    expect(messageHeadings[0].querySelector('a:not([href])')?.textContent).toBe('Unsafe link');
    expect(messageHeadings[0].querySelector('script')).toBeNull();
    expect(messageHeadings[1].querySelector('em')?.textContent).toBe('Neges ddiogel');
    expect(messageHeadings[1].querySelector('img')).toBeNull();

    const terms = termsFixture.nativeElement as HTMLElement;
    expect(terms.querySelector('h2')?.textContent).toBe('Safe terms');
    expect(terms.querySelector('a[href="/privacy"]')?.textContent).toBe('Privacy');
    expect(terms.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(terms.querySelector('a:not([href])')?.textContent).toBe('Unsafe link');
    expect(terms.querySelector('script')).toBeNull();
  });
});
