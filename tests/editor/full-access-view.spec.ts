import { provideHttpClient } from '@angular/common/http';
import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, NavigationEnd, Router, provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StoreModule } from '@ngrx/store';
import { EffectsModule } from '@ngrx/effects';
import { MediaViewerModule } from '@hmcts/media-viewer';
import { CaseFullAccessViewComponent, CaseViewerModule, DraftService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { AbstractAppConfig, CaseField, CaseTab, CaseView, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslatePipe, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { ActivityPollingService } from '@hmcts/rpx-xui-core-lib/case/activity';
import { AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { ErrorNotifierService, NavigationNotifierService } from '@hmcts/rpx-xui-core-lib/case/feedback/state';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ConvertHrefToRouterService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/convert-href-to-router.service';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services';
import { CaseFlagStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-flag-state.service';

export const registered = true;
let fixture: ComponentFixture<CaseFullAccessViewComponent> | undefined;
afterEach(() => { fixture?.destroy(); fixture = undefined; vi.restoreAllMocks(); });

function textField(id: string, value: string): CaseField {
  return Object.assign(new CaseField(), { id, label: id, value, display_context: 'READONLY',
    field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' }) });
}
function details(): CaseView {
  return Object.assign(new CaseView(), {
    case_id: '1234567890123456', state: { title_display: '' },
    case_type: { id: 'Synthetic', jurisdiction: { id: 'TEST' }, printEnabled: true },
    triggers: [{ id: 'edit', name: 'Edit case', order: 1 }, { id: 'hidden', name: 'Hidden event', order: 2 }],
    metadataFields: [textField('allowed', 'No')], tabs: [
      Object.assign(new CaseTab(), { id: 'later', label: 'Later', order: 2, fields: [textField('laterValue', 'Second tab value')] }),
      Object.assign(new CaseTab(), { id: 'overview', label: 'Overview', order: 1, fields: [textField('summary', 'Visible case summary')] }),
      Object.assign(new CaseTab(), { id: 'secret', label: 'Conditional tab', order: 0, show_condition: 'allowed="Yes"', fields: [textField('secret', 'Conditional content')] })
    ]
  });
}
async function mount(caseDetails = details(), options: { print?: boolean; selector?: boolean } = {}) {
  const errors = new Subject<unknown>();
  const routes = new Subject<NavigationEnd>();
  const navigate = vi.fn().mockResolvedValue(true);
  const announceError = vi.fn((value: unknown) => errors.next(value));
  const activity = new Subject();
  // Retained viewer/payment integration is outside this viewer-only fixture; real viewer children stay compiled.
  TestBed.overrideModule(MediaViewerModule, { set: { imports: [], declarations: [], exports: [], providers: [] } });
  await TestBed.configureTestingModule({
    imports: [CaseViewerModule, StoreModule.forRoot({}), EffectsModule.forRoot([])],
    providers: [provideHttpClient(), provideRouter([]), provideNoopAnimations(), provideCoreMarkdown(), RpxTranslatePipe,
      { provide: AbstractAppConfig, useValue: { getEventsToHide: () => ['hidden'] } },
      { provide: ActivatedRoute, useValue: { snapshot: { data: { case: caseDetails }, params: {}, queryParams: {} } } },
      { provide: Router, useValue: { events: routes, navigate, createUrlTree: (): null => null, serializeUrl: () => '' } },
      { provide: Location, useValue: { path: () => '/cases#Overview', subscribe: () => ({ unsubscribe: (): void => undefined }) } },
      { provide: RpxTranslationService, useValue: { language$: new BehaviorSubject('en'), language: 'en', getTranslation$: (value: string) => of(value) } },
      { provide: ActivityPollingService, useValue: { isEnabled: false, subscribeToActivity: () => activity } },
      { provide: ErrorNotifierService, useValue: { errorSource: errors, announceError } },
      { provide: AlertService, useValue: { clear: vi.fn() } },
      { provide: DraftService, useValue: { deleteDraft: vi.fn() } },
      { provide: NavigationNotifierService, useValue: { announceNavigation: vi.fn() } },
      { provide: ConvertHrefToRouterService, useValue: { getHrefMarkdownLinkContent: () => of('Default'), callAngularRouter: vi.fn() } },
      { provide: SessionStorageService, useValue: { removeItem: vi.fn() } },
      { provide: LinkedCasesService, useValue: { resetLinkedCaseData: vi.fn() } },
      { provide: CaseFlagStateService, useValue: { resetInitialCaseFlags: vi.fn() } }
    ]
  }).compileComponents();
  fixture = TestBed.createComponent(CaseFullAccessViewComponent);
  fixture.componentRef.setInput('caseDetails', caseDetails);
  fixture.componentRef.setInput('hasPrint', options.print ?? true);
  fixture.componentRef.setInput('hasEventSelector', options.selector ?? true);
  document.body.appendChild(fixture.nativeElement);
  await render();
  return { view: fixture.componentInstance, root: fixture.nativeElement as HTMLElement, errors, routes, navigate, announceError };
}
async function render() {
  fixture!.changeDetectorRef.markForCheck();
  fixture!.detectChanges();
  await fixture!.whenStable();
  fixture!.detectChanges();
}

describe('Full-access case viewer rendered contracts', () => {
  it('sorts and filters tabs using actual case values and renders the selected real field reader', async () => {
    const { view, root } = await mount();
    expect(Array.from(root.querySelectorAll('[role="tab"]')).map(tab => tab.textContent!.trim())).toEqual(['Overview', 'Later']);
    expect(root.querySelector('ccd-read-text-field')!.textContent).toContain('Visible case summary');
    expect(root.textContent).not.toContain('Conditional content');
    expect(view.formGroup.get('data')!.value).toMatchObject({ allowed: 'No', summary: 'Visible case summary' });
    (root.querySelectorAll<HTMLElement>('[role="tab"]')[1]).click();
    await render();
    expect(root.querySelector('[role="tab"][aria-selected="true"]')!.textContent).toContain('Later');
    expect(root.querySelector('ccd-read-text-field')!.textContent).toContain('Second tab value');
  });

  it('selects the rendered tab after route navigation and releases route listeners on destroy', async () => {
    const { root, view, routes, errors } = await mount();
    expect(routes.observed).toBe(true);
    routes.next(new NavigationEnd(7, '/cases#Later', '/cases#Later'));
    await render();
    expect(root.querySelector('[role="tab"][aria-selected="true"]')!.textContent).toContain('Later');
    expect(root.querySelector('ccd-read-text-field')!.textContent).toContain('Second tab value');
    fixture!.destroy(); fixture = undefined;
    expect(routes.observed).toBe(false);
    expect(errors.observed).toBe(false);
    routes.next(new NavigationEnd(8, '/cases#Overview', '/cases#Overview'));
    expect(view.selectedTabIndex).toBe(1);
  });

  it('renders print only when both host and case configuration allow it and the case is not a draft', async () => {
    const { root } = await mount();
    expect(root.querySelector<HTMLAnchorElement>('#case-viewer-control-print')).not.toBeNull();
    fixture!.componentRef.setInput('hasPrint', false);
    await render();
    expect(root.querySelector('#case-viewer-control-print')).toBeNull();
    fixture!.componentRef.setInput('hasPrint', true);
    fixture!.componentInstance.caseDetails.case_type.printEnabled = false;
    await render();
    expect(root.querySelector('#case-viewer-control-print')).toBeNull();
    fixture!.componentInstance.caseDetails.case_type.printEnabled = true;
    fixture!.componentInstance.caseDetails.case_id = 'DRAFT123';
    await render();
    expect(root.querySelector('#case-viewer-control-print')).toBeNull();
  });

  it('filters hidden events and disables the real Go button for callback errors until the selection changes', async () => {
    const { root, errors, view } = await mount();
    const select = root.querySelector<HTMLSelectElement>('ccd-event-trigger select')!;
    expect(Array.from(select.options).map(option => option.textContent!.trim())).toEqual(['Edit case']);
    const button = root.querySelector<HTMLButtonElement>('ccd-event-trigger button')!;
    expect(button.disabled).toBe(false);
    errors.next({ status: 400, callbackErrors: ['Synthetic callback rejection'] });
    await render();
    expect(button.disabled).toBe(true);
    expect(root.querySelector('#errors')!.textContent).toContain('Synthetic callback rejection');
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await render();
    expect(button.disabled).toBe(false);
    expect(view.ignoreWarning).toBe(false);
    expect(button.textContent!.trim()).toBe('Go');
  });

  it('shows specific validation errors and ignores access-denied notifications without replacing the current case', async () => {
    const { root, errors, view } = await mount();
    const original = view.caseDetails;
    for (const status of [401, 403]) {
      errors.next({ status, message: 'Do not display denied details' });
      await render();
      expect(root.textContent).not.toContain('Do not display denied details');
    }
    errors.next({ status: 400, message: 'Fix the entered field', details: { field_errors: [{ message: 'Answer is required' }] } });
    await render();
    expect(root.querySelector('#edit-case-event_error-details-heading')!.textContent).toContain('The callback data failed validation');
    expect(root.textContent).toContain('Answer is required');
    expect(root.querySelector('#edit-case-event_error-summary-heading')).toBeNull();
    expect(view.caseDetails).toBe(original);
    fixture!.destroy(); fixture = undefined;
    expect(errors.observed).toBe(false);
  });

  for (const external of [false, true]) {
    it(`keeps active case-flag notifications ${external ? 'hidden for external' : 'visible for internal'} display mode`, async () => {
      const data = details();
      data.tabs.push(Object.assign(new CaseTab(), { id: 'flags', label: 'Case flags', order: 3, fields: [
        Object.assign(new CaseField(), { id: 'launcher', field_type: { id: 'FlagLauncher', type: 'FlagLauncher' }, display_context_parameter: external ? '#ARGUMENT(READ,EXTERNAL)' : '#ARGUMENT(READ)' }),
        Object.assign(new CaseField(), { id: 'partyFlags', field_type: { id: 'Flags', type: 'Complex', complex_fields: [] },
          value: { details: [{ id: 'active', value: { name: 'Synthetic concern', status: 'Active' } }, { id: 'inactive', value: { status: 'Inactive' } }] } })
      ] }));
      const { root, view } = await mount(data);
      expect(view.activeCaseFlags).toBe(true);
      expect(view.caseFlagsExternalUser).toBe(external);
      const banner = root.querySelector('ccd-notification-banner');
      if (external) expect(banner).toBeNull();
      else {
        expect(banner!.textContent).toContain('There is 1 active flag on this case.');
        expect(banner!.querySelector('a')!.textContent).toBe('View case flags');
      }
    });
  }
});
