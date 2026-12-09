import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Activity, ActivityComponent, ActivityModule, ActivityPollingService, DisplayMode } from '@hmcts/rpx-xui-core-lib/case/activity';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';

describe('Activity public rendered parity', () => {
  let fixture: ComponentFixture<ActivityComponent>;
  let enabled: boolean;
  let initialActivity: Activity;
  let subscribeToActivity: ReturnType<typeof vi.fn>;

  const activity = (values: Partial<Activity> = {}): Activity => Object.assign(new Activity(), {
    caseId: 'case-activity-1', viewers: [], editors: [], unknownViewers: 0, unknownEditors: 0, ...values
  });

  beforeEach(async () => {
    enabled = true;
    initialActivity = activity();
    subscribeToActivity = vi.fn((_caseId: string, observer: (value: Activity) => void) => {
      observer(initialActivity);
      return { complete: vi.fn() };
    });
    await TestBed.configureTestingModule({
      imports: [ActivityModule],
      providers: [
        { provide: ActivityPollingService, useValue: { get isEnabled() { return enabled; }, subscribeToActivity } },
        {
          provide: RpxTranslationService,
          useValue: {
            getTranslation$: (phrase: string) => of(phrase),
            getTranslationWithReplacements$: (phrase: string, _replacements: unknown, literals?: Record<string, string>) =>
              of(Object.entries(literals ?? {}).reduce((text, [key, value]) => text.replaceAll(`%${key}%`, value), phrase)),
            getTranslationWithYesOrNo$: (phrase: string) => of(phrase)
          }
        }
      ]
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  function render(mode: DisplayMode, values: Partial<Activity> = {}): void {
    fixture?.destroy();
    initialActivity = activity(values);
    fixture = TestBed.createComponent(ActivityComponent);
    fixture.componentInstance.caseId = 'case-activity-1';
    fixture.componentInstance.displayMode = mode;
    fixture.detectChanges();
  }

  it('hides its wrapper when activity is disabled', () => {
    enabled = false;
    render(DisplayMode.BANNER);

    expect(subscribeToActivity).toHaveBeenCalledWith('case-activity-1', expect.any(Function));
    expect(fixture.nativeElement.querySelector('.activityComponent')).toBeNull();
    expect(fixture.componentInstance.isActiveCase()).toBeFalsy();
  });

  it('renders BANNER states for known and unknown participants', () => {
    render(DisplayMode.BANNER);
    expect(fixture.nativeElement.querySelector('.activityComponent')).not.toBeNull();
    expect(fixture.componentInstance.isActiveCase()).toBeFalsy();
    expect(fixture.nativeElement.querySelectorAll('ccd-activity-banner')).toHaveLength(0);

    render(DisplayMode.BANNER, { viewers: [{ forename: 'Viewer', surname: 'One' }] });
    expect(fixture.componentInstance.isActiveCase()).toBeTruthy();
    expect(Array.from(fixture.nativeElement.querySelectorAll('ccd-activity-banner')).map((node: Element) => node.getAttribute('bannerType'))).toEqual(['viewer']);
    expect(fixture.nativeElement.textContent).toContain('Viewer One is viewing this case');

    render(DisplayMode.BANNER, { editors: [{ forename: 'Editor', surname: 'One' }] });
    expect(fixture.componentInstance.isActiveCase()).toBeTruthy();
    expect(Array.from(fixture.nativeElement.querySelectorAll('ccd-activity-banner')).map((node: Element) => node.getAttribute('bannerType'))).toEqual(['editor']);
    expect(fixture.nativeElement.textContent).toContain('This case is being updated by Editor One');

    render(DisplayMode.BANNER, { unknownEditors: 1 });
    expect(fixture.componentInstance.isActiveCase()).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('This case is being updated by 1 user');

    render(DisplayMode.BANNER, { unknownViewers: 2 });
    expect(fixture.componentInstance.isActiveCase()).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('2 users are viewing this case');

    render(DisplayMode.BANNER, {
      editors: [{ forename: 'Editor', surname: 'One' }],
      viewers: [{ forename: 'Viewer', surname: 'One' }]
    });
    expect(Array.from(fixture.nativeElement.querySelectorAll('ccd-activity-banner')).map((node: Element) => node.getAttribute('bannerType'))).toEqual(['editor', 'viewer']);
  });

  it('renders ICON descriptions and image paths for known and unknown participants', () => {
    render(DisplayMode.ICON, { viewers: [{ forename: 'Viewer', surname: 'One' }] });
    let images = Array.from(fixture.nativeElement.querySelectorAll('ccd-activity-icon img')) as HTMLImageElement[];
    expect(images.map(image => image.getAttribute('src'))).toEqual(['assets/img/viewer.png']);
    expect(images[0].alt).toBe('Viewer One is viewing this case');

    render(DisplayMode.ICON, { viewers: [{ forename: 'Viewer', surname: 'One' }, { forename: 'Viewer', surname: 'Two' }] });
    images = Array.from(fixture.nativeElement.querySelectorAll('ccd-activity-icon img')) as HTMLImageElement[];
    expect(images[0].alt).toBe('Viewer One and Viewer Two are viewing this case');

    render(DisplayMode.ICON, { viewers: [
      { forename: 'Viewer', surname: 'One' },
      { forename: 'Viewer', surname: 'Two' },
      { forename: 'Viewer', surname: 'Three' }
    ] });
    images = Array.from(fixture.nativeElement.querySelectorAll('ccd-activity-icon img')) as HTMLImageElement[];
    expect(images[0].alt).toBe('Viewer One, Viewer Two and Viewer Three are viewing this case');

    render(DisplayMode.ICON, { editors: [{ forename: 'Editor', surname: 'One' }] });
    images = Array.from(fixture.nativeElement.querySelectorAll('ccd-activity-icon img')) as HTMLImageElement[];
    expect(images.map(image => image.getAttribute('src'))).toEqual(['assets/img/editor.png']);
    expect(images[0].alt).toBe('This case is being updated by Editor One');

    render(DisplayMode.ICON, { editors: [{ forename: 'Editor', surname: 'One' }, { forename: 'Editor', surname: 'Two' }] });
    images = Array.from(fixture.nativeElement.querySelectorAll('ccd-activity-icon img')) as HTMLImageElement[];
    expect(images[0].alt).toBe('This case is being updated by Editor One and Editor Two');

    render(DisplayMode.ICON, {
      editors: [{ forename: 'Editor', surname: 'One' }],
      viewers: [{ forename: 'Viewer', surname: 'One' }]
    });
    images = Array.from(fixture.nativeElement.querySelectorAll('ccd-activity-icon img')) as HTMLImageElement[];
    expect(images.map(image => image.getAttribute('src'))).toEqual(['assets/img/editor.png', 'assets/img/viewer.png']);
    expect(images.map(image => image.alt)).toEqual([
      'This case is being updated by Editor One', 'Viewer One is viewing this case'
    ]);

    render(DisplayMode.ICON, { unknownEditors: 2, unknownViewers: 1 });
    images = Array.from(fixture.nativeElement.querySelectorAll('ccd-activity-icon img')) as HTMLImageElement[];
    expect(images.map(image => image.alt)).toEqual([
      'This case is being updated by 2 users', '1 user is viewing this case'
    ]);
  });
});
