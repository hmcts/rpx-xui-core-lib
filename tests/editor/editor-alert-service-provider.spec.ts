import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import {
  CaseEditWizardGuard,
  CaseEditorModule,
  EventTriggerService,
  RouterHelperService,
  WizardFactoryService
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseEventTrigger } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

export const registered = true;

describe('Core editor AlertService provider', () => {
  it('resolves the Core AlertService used by CaseEditWizardGuard through CaseEditorModule', async () => {
    const routerEvents = new Subject();
    const router = {
      events: routerEvents,
      navigate: vi.fn().mockResolvedValue(true)
    };
    const eventTriggerSource = new Subject<CaseEventTrigger>();
    const eventTriggerService = {
      eventTriggerSource,
      announceEventTrigger: (eventTrigger: CaseEventTrigger) => eventTriggerSource.next(eventTrigger)
    };
    const eventTrigger = {
      hasFields: () => true,
      hasPages: () => true,
      case_fields: [],
      wizard_pages: []
    } as unknown as CaseEventTrigger;

    await TestBed.configureTestingModule({
      imports: [CaseEditorModule],
      providers: [
        { provide: Router, useValue: router },
        { provide: EventTriggerService, useValue: eventTriggerService },
        { provide: RouterHelperService, useValue: { getUrlSegmentsFromRoot: () => ['cases', 'case-1', 'trigger'] } },
        { provide: WizardFactoryService, useValue: { create: () => ({ hasPage: () => false, firstPage: () => ({ id: 'first-page' }) }) } },
        {
          provide: RpxTranslationService,
          useValue: {
            getTranslation$: (phrase: string) => of(phrase),
            getTranslationWithReplacements$: (phrase: string) => of(phrase)
          }
        }
      ]
    }).compileComponents();

    const alertService = TestBed.inject(AlertService);
    const alertError = vi.spyOn(alertService, 'error');
    const guard = TestBed.inject(CaseEditWizardGuard);
    const route = {
      parent: { data: { eventTrigger } },
      params: { page: 'missing-page' },
      queryParams: {}
    } as unknown as ActivatedRouteSnapshot;

    await expect(guard.resolve(route)).resolves.toBe(true);
    await vi.waitFor(() => expect(alertError).toHaveBeenCalledWith({
      phrase: 'No page could be found for %PAGEID%',
      replacements: { PAGEID: 'missing-page' }
    }));
  });
});
