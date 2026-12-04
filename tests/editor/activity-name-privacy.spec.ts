import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Activity, ActivityModule, ActivityComponent, ActivityPollingService, DisplayMode } from '@hmcts/rpx-xui-core-lib/case/activity';
import { db } from '../../projects/core-lib/i18n/lib/db';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';

const config = { baseUrl: '/translations', debounceTimeMs: 10, validity: { days: 1 }, testMode: false };

async function waitFor<T>(probe: () => T | undefined | Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    const value = await probe();
    if (value !== undefined) return value;
    await new Promise<void>(resolve => setTimeout(resolve, 5));
  }
  throw new Error('Timed out waiting for the activity translation request');
}

describe('activity translation privacy', () => {
  let fixture: ComponentFixture<ActivityComponent> | undefined;
  let service: RpxTranslationService;
  let http: HttpTestingController;
  let activityToEmit: Activity | undefined;

  beforeEach(async () => {
    document.cookie = 'exui-preferred-language=cy; SameSite=Strict;';
    await db.open();
    await db.translations.clear();
    activityToEmit = undefined;
    TestBed.configureTestingModule({
      imports: [ActivityModule],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivityPollingService,
          useValue: {
            isEnabled: true,
            subscribeToActivity: (_caseId: string, observer: (activity: Activity) => void) => {
              if (activityToEmit) observer(activityToEmit);
              return { complete: (): void => undefined };
            }
          }
        },
        {
          provide: RpxTranslationService,
          useFactory: () => new RpxTranslationService(config, TestBed.inject(HttpClient))
        }
      ]
    });
    await TestBed.compileComponents();
    service = TestBed.inject(RpxTranslationService);
    service.language = 'cy';
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(async () => {
    fixture?.destroy();
    fixture = undefined;
    service?.ngOnDestroy();
    http?.verify({ ignoreCancelled: true });
    await db.translations.clear();
    db.close();
    document.cookie = 'exui-preferred-language=; Max-Age=0; SameSite=Strict;';
    TestBed.resetTestingModule();
  });

  it('keeps caseworker names in rendered Welsh activity text but out of translation requests and IndexedDB', async () => {
    const caseworkerName = 'SyntheticCaseworker 4817';
    const viewerName = 'SyntheticViewer 9264';
    activityToEmit = Object.assign(new Activity(), {
      caseId: 'case-1',
      editors: [{ forename: 'SyntheticCaseworker', surname: '4817' }],
      viewers: [{ forename: 'SyntheticViewer', surname: '9264' }],
      unknownEditors: 0,
      unknownViewers: 0
    });
    fixture = TestBed.createComponent(ActivityComponent);
    fixture.componentInstance.caseId = 'case-1';
    fixture.componentInstance.displayMode = DisplayMode.BANNER;
    fixture.detectChanges();

    const request = await waitFor(() => http.match('/translations/cy')[0]);
    const requestBody = request.request.body as { phrases: string[] };
    expect(requestBody.phrases).toContain('This case is being updated by');
    expect(requestBody.phrases).toContain('is viewing this case');
    expect(JSON.stringify(requestBody)).not.toContain(caseworkerName);
    expect(JSON.stringify(requestBody)).not.toContain(viewerName);

    request.flush({ translations: {
      'This case is being updated by': 'Mae’r achos yn cael ei ddiweddaru gan',
      'is viewing this case': 'yn edrych ar yr achos hwn'
    } });
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();

    const rendered = fixture.nativeElement.textContent as string;
    expect(rendered).toContain('Mae’r achos yn cael ei ddiweddaru gan');
    expect(rendered).toContain(caseworkerName);
    expect(rendered).toContain(viewerName);
    expect(rendered).toContain('yn edrych ar yr achos hwn');
    await waitFor(async () => (await db.translations.count()) > 0 ? true : undefined);
    const cache = JSON.stringify(await db.translations.toArray());
    expect(cache).not.toContain(caseworkerName);
    expect(cache).not.toContain(viewerName);
  });
});
