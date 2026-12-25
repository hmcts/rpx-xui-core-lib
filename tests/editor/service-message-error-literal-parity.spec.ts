import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform } from '@angular/core';
import { RouterTestingModule } from '@angular/router/testing';
import { NEVER } from 'rxjs';
import {
  FeatureToggleService
} from '@hmcts/rpx-xui-core-lib/ui/feature-toggle';
import {
  ServiceMessageComponent,
  ServiceMessagesComponent
} from '@hmcts/rpx-xui-core-lib/ui/service-messages';
import { SafeHtmlModule } from '@hmcts/rpx-xui-core-lib/ui/safe-html';
import { afterEach, describe, expect, it } from 'vitest';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslationPipe implements PipeTransform {
  transform(value: string): string { return value; }
}

describe('CommonLib service-message error rendering parity', () => {
  let fixture: ComponentFixture<ServiceMessagesComponent> | undefined;

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  it('renders configuration error messages as literal text instead of parsing markup', async () => {
    const message = '<img src="x" onerror="window.__messageMarkupExecuted = true"><b>Unsafe formatting</b>';
    await TestBed.configureTestingModule({
      declarations: [ServiceMessagesComponent, ServiceMessageComponent, TranslationPipe],
      imports: [RouterTestingModule, SafeHtmlModule],
      providers: [{
        provide: FeatureToggleService,
        useValue: { getValue: () => NEVER }
      }]
    }).compileComponents();

    fixture = TestBed.createComponent(ServiceMessagesComponent);
    fixture.componentInstance.userRoles = ['caseworker'];
    fixture.componentInstance.featureToggleKey = 'service-message-error-parity';
    fixture.componentInstance.serviceMessageCookie = 'core-service-message-error-parity';
    fixture.componentInstance.isBannerError = true;
    fixture.componentInstance.bannerErrorMsgs = [{
      message,
      index: 1,
    }];
    fixture.detectChanges();

    const paragraph = fixture.nativeElement.querySelector('.hmcts-banner__message p') as HTMLParagraphElement;

    expect(paragraph.textContent).toBe(message);
    expect(paragraph.querySelector('img, b')).toBeNull();
  });
});
