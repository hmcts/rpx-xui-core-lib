import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AlertModule as CoreAlertModule } from '@hmcts/rpx-xui-core-lib/case/editor-alert';
import { BodyModule as CoreBodyModule } from '@hmcts/rpx-xui-core-lib/case/editor-body';
import { NotificationBannerModule as CoreNotificationBannerModule } from '@hmcts/rpx-xui-core-lib/case/editor-notification-banner';
import { FootersModule as CoreFootersModule } from '@hmcts/rpx-xui-core-lib/case/editor-footer';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';
import { HeaderBarComponent as CoreHeaderBarComponent, HeadersModule as CoreHeadersModule } from '@hmcts/rpx-xui-core-lib/case/editor-header';
import { AlertModule as EditorAlertModule } from '../../projects/core-lib/case/editor-source/lib/components/banners/alert';
import { NotificationBannerModule as EditorNotificationBannerModule } from '../../projects/core-lib/case/editor-source/lib/components/banners/notification-banner';
import { FootersModule as EditorFootersModule } from '../../projects/core-lib/case/editor-source/lib/components/footer/footers.module';
import { HeaderBarComponent as EditorHeaderBarComponent, HeadersModule as EditorHeadersModule } from '../../projects/core-lib/case/editor-source/lib/components/header';
import { BodyModule as EditorBodyModule } from '../../projects/core-lib/case/editor-source/lib/components/body';

export const registered = true;

@Component({
  imports: [CoreHeadersModule],
  template: '<cut-header-bar title="Packaged toolkit consumer" username="consumer@example.test" />'
})
class ToolkitHeaderConsumer {}

describe('Toolkit shell entry identity', () => {
  it('keeps existing editor module imports identical to the selective Core entries', () => {
    expect(EditorBodyModule).toBe(CoreBodyModule);
    expect(EditorAlertModule).toBe(CoreAlertModule);
    expect(EditorNotificationBannerModule).toBe(CoreNotificationBannerModule);
    expect(EditorFootersModule).toBe(CoreFootersModule);
    expect(EditorHeadersModule).toBe(CoreHeadersModule);
    expect(EditorHeaderBarComponent).toBe(CoreHeaderBarComponent);
  });
});

describe('Toolkit shell consumer', () => {
  it('renders the configured title through the public header module', async () => {
    await TestBed.configureTestingModule({
      imports: [ToolkitHeaderConsumer],
      providers: [{
        provide: RpxTranslationService,
        useValue: {
          getTranslation$: (phrase: string) => of(phrase === 'Packaged toolkit consumer' ? 'Translated consumer title' : phrase)
        } satisfies Pick<RpxTranslationService, 'getTranslation$'>
      }]
    }).compileComponents();
    const fixture = TestBed.createComponent(ToolkitHeaderConsumer);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('cut-header-bar header[role="banner"] .title')?.textContent?.trim())
      .toBe('Translated consumer title');
  });
});
