import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { CaseEditWizardGuard, WizardFactoryService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseEventTrigger, CaseField, EVENT_START_FIRST_PAGE_REDIRECT, WizardPage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

export const registered = true;

const parentUrlSegments = ['', 'case', '123', 'trigger', 'editEvent'];
const queryParams = { tid: 'task-42', origin: 'worklist' };
const redirectState = { [EVENT_START_FIRST_PAGE_REDIRECT]: true };

function caseField(id: string, value: string): CaseField {
  return Object.assign(new CaseField(), { id, value });
}

function wizardPage(id: string, order: number, showCondition = ''): WizardPage {
  return Object.assign(new WizardPage(), { id, order, show_condition: showCondition });
}

type HarnessOptions = {
  fields?: CaseField[] | null;
  pages?: WizardPage[] | null;
  routeParams?: Record<string, string>;
};

function setup(options: HarnessOptions = {}, navigate = vi.fn().mockResolvedValue(true)) {
  const fields = options.fields === undefined ? [caseField('Gate', 'closed')] : options.fields;
  const pages = options.pages === undefined ? [wizardPage('existing', 1)] : options.pages;
  const eventTrigger = Object.assign(new CaseEventTrigger(), {
    case_fields: fields as CaseField[],
    wizard_pages: pages as WizardPage[],
  });
  const route = {
    parent: { data: { eventTrigger } },
    params: options.routeParams ?? { page: 'existing' },
    queryParams,
  } as unknown as ActivatedRouteSnapshot;
  const eventTriggerSource = new Subject<CaseEventTrigger>();
  const eventTriggerService = {
    eventTriggerSource,
    announceEventTrigger: (trigger: CaseEventTrigger) => eventTriggerSource.next(trigger),
  };
  const router = { navigate };
  const routerHelper = { getUrlSegmentsFromRoot: vi.fn(() => [...parentUrlSegments]) };
  const alertService = { error: vi.fn() };
  const errorHandler = { handleError: vi.fn() };
  const guard = new CaseEditWizardGuard(
    router as unknown as Router,
    routerHelper as never,
    new WizardFactoryService(),
    alertService as never,
    eventTriggerService as never,
    errorHandler as never,
  );

  return { alertService, errorHandler, eventTrigger, guard, navigate, route, routerHelper };
}

describe('CaseEditWizardGuard Toolkit migration parity', () => {
  const submitCases: [string, CaseField[] | null, WizardPage[] | null][] = [
    ['null case fields', null, [wizardPage('page-one', 1)]],
    ['empty case fields', [], [wizardPage('page-one', 1)]],
    ['null wizard pages', [caseField('Gate', 'closed')], null],
    ['empty wizard pages', [caseField('Gate', 'closed')], []],
  ];

  it.each(submitCases)('routes to submit when the event has %s and preserves query parameters', async (_caseName, fields, pages) => {
    const harness = setup({ fields, pages });

    await expect(harness.guard.resolve(harness.route)).resolves.toBe(true);
    expect(harness.navigate).toHaveBeenCalledExactlyOnceWith(
      [...parentUrlSegments, 'submit'],
      { queryParams },
    );
    await harness.navigate.mock.results[0].value;
    expect(harness.alertService.error).not.toHaveBeenCalled();
  });

  function pagesWithFirstVisiblePage(): WizardPage[] {
    return [wizardPage('hidden-first', 1, 'Gate="open"'), wizardPage('first-visible', 2)];
  }

  const pageParameterCases: [string, Record<string, string>][] = [
    ['missing', {}],
    ['empty', { page: '' }],
  ];

  it.each(pageParameterCases)('redirects when the route page parameter is %s to the first visible page and marks the internal redirect', async (_caseName, routeParams) => {
    const harness = setup({ fields: [caseField('Gate', 'closed')], pages: pagesWithFirstVisiblePage(), routeParams });

    await expect(harness.guard.resolve(harness.route)).resolves.toBe(true);
    expect(harness.navigate).toHaveBeenCalledExactlyOnceWith(
      [...parentUrlSegments, 'first-visible'],
      { queryParams, state: redirectState },
    );
    await harness.navigate.mock.results[0].value;
    expect(harness.alertService.error).not.toHaveBeenCalled();
  });

  it('falls back to submit with redirect state when every wizard page is hidden', async () => {
    const harness = setup({
      fields: [caseField('Gate', 'closed')],
      pages: [wizardPage('hidden-one', 1, 'Gate="open"'), wizardPage('hidden-two', 2, 'Gate="ready"')],
      routeParams: {},
    });

    await expect(harness.guard.resolve(harness.route)).resolves.toBe(true);
    expect(harness.navigate).toHaveBeenCalledExactlyOnceWith(
      [...parentUrlSegments, 'submit'],
      { queryParams, state: redirectState },
    );
    await harness.navigate.mock.results[0].value;
    expect(harness.alertService.error).not.toHaveBeenCalled();
  });

  it('resolves a configured page without redirecting', async () => {
    const harness = setup({
      fields: [caseField('Gate', 'closed')],
      pages: [wizardPage('existing', 1)],
      routeParams: { page: 'existing' },
    });

    await expect(harness.guard.resolve(harness.route)).resolves.toBe(true);
    expect(harness.navigate).not.toHaveBeenCalled();
    expect(harness.alertService.error).not.toHaveBeenCalled();
  });

  it('raises the unknown-page alert only after the first-page redirect completes', async () => {
    let finishNavigation!: (succeeded: boolean) => void;
    const navigationPromise = new Promise<boolean>(resolve => { finishNavigation = resolve; });
    const navigate = vi.fn(() => navigationPromise);
    const harness = setup({
      fields: [caseField('Gate', 'closed')],
      pages: pagesWithFirstVisiblePage(),
      routeParams: { page: 'unknown-page' },
    }, navigate);

    await expect(harness.guard.resolve(harness.route)).resolves.toBe(true);
    expect(harness.navigate).toHaveBeenCalledExactlyOnceWith(
      [...parentUrlSegments, 'first-visible'],
      { queryParams, state: redirectState },
    );
    expect(harness.alertService.error).not.toHaveBeenCalled();

    finishNavigation(true);
    await navigationPromise;
    expect(harness.alertService.error).toHaveBeenCalledExactlyOnceWith({
      phrase: 'No page could be found for %PAGEID%',
      replacements: { PAGEID: 'unknown-page' },
    });
  });

  it('shows the recovery alert only after a stale page redirect rejects', async () => {
    let rejectNavigation!: (error: Error) => void;
    const navigationPromise = new Promise<boolean>((_resolve, reject) => { rejectNavigation = reject; });
    const navigate = vi.fn(() => navigationPromise);
    const harness = setup({
      pages: pagesWithFirstVisiblePage(),
      routeParams: { page: 'unknown-page' },
    }, navigate);

    await expect(harness.guard.resolve(harness.route)).resolves.toBe(true);
    expect(harness.navigate).toHaveBeenCalledExactlyOnceWith(
      [...parentUrlSegments, 'first-visible'],
      { queryParams, state: redirectState },
    );
    expect(harness.alertService.error).not.toHaveBeenCalled();
    expect(harness.errorHandler.handleError).not.toHaveBeenCalled();

    const failure = new Error('navigation failed');
    rejectNavigation(failure);
    await expect(navigationPromise).rejects.toBe(failure);
    expect(harness.alertService.error).toHaveBeenCalledExactlyOnceWith({ phrase: 'Unable to navigate to the first page' });
    expect(harness.errorHandler.handleError).toHaveBeenCalledTimes(1);
    expect(harness.errorHandler.handleError.mock.calls[0][0]).toBe(failure);
  });

  it('forwards unrelated first-page navigation failures to the host error handler', async () => {
    const failure = new Error('navigation failed');
    const navigate = vi.fn(() => Promise.reject(failure));
    const harness = setup({ pages: pagesWithFirstVisiblePage(), routeParams: {} }, navigate);

    await expect(harness.guard.resolve(harness.route)).resolves.toBe(true);
    await expect(navigate.mock.results[0].value).rejects.toBe(failure);

    expect(harness.errorHandler.handleError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(harness.alertService.error).not.toHaveBeenCalled();
  });
});
