import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterModule } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ShareCaseModule } from '@hmcts/rpx-xui-core-lib/case/share-case';
import type { SharedCase } from '@hmcts/rpx-xui-core-lib/case/sharing';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { TermsDisplayModule } from '@hmcts/rpx-xui-core-lib/terms/display';

@Component({
  selector: 'test-commonlib-composed-modules-host',
  template: `
    <xuilib-tc-display-html><h2 data-testid="direct-html-terms">Direct HTML terms</h2></xuilib-tc-display-html>
    <xuilib-tc-display-plain><p data-testid="direct-plain-terms">Projected plain terms.</p></xuilib-tc-display-plain>
    <xuilib-share-case-confirm [shareCases$]="shareCases$" completeLink="/complete"></xuilib-share-case-confirm>
  `,
  standalone: false
})
class CommonLibComposedModulesHost {
  readonly shareCases$ = of<SharedCase[]>([{
    caseId: 'case-compose-1',
    caseTitle: 'Family case',
    sharedWith: [],
    pendingShares: [],
    pendingUnshares: []
  }]);
}

describe('CommonLib composed public modules rendered parity', () => {
  let fixture: ComponentFixture<CommonLibComposedModulesHost> | undefined;

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  it('mounts direct terms displays and share confirmation in one host', async () => {
    await TestBed.configureTestingModule({
      imports: [
        NoopAnimationsModule,
        RouterModule.forRoot([]),
        ShareCaseModule,
        TermsDisplayModule
      ],
      declarations: [CommonLibComposedModulesHost],
      providers: [{
        provide: RpxTranslationService,
        useValue: {
          getTranslation$: (value: string) => of(value),
          getTranslationWithReplacements$: (value: string) => of(value),
          getTranslationWithYesOrNo$: (value: string) => of(value)
        }
      }]
    }).compileComponents();

    fixture = TestBed.createComponent(CommonLibComposedModulesHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('xuilib-tc-display-html')).toHaveLength(1);
    expect(host.querySelector('[data-testid="direct-html-terms"]')?.textContent?.trim()).toBe('Direct HTML terms');
    expect(host.querySelector('xuilib-tc-display-html h2')?.textContent?.trim()).toBe('Direct HTML terms');
    expect(host.querySelectorAll('xuilib-tc-display-plain')).toHaveLength(1);
    expect(host.querySelector('[data-testid="direct-plain-terms"]')?.textContent?.trim()).toBe('Projected plain terms.');
    expect(host.querySelectorAll('xuilib-share-case-confirm')).toHaveLength(1);
    expect(host.querySelector('#share-case-nav button')?.textContent?.trim()).toBe('Confirm');
  });
});
