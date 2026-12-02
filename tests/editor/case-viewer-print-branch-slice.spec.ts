import { BehaviorSubject, EMPTY, Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseView, CasePrintDocument } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CasePrinterComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/printer/case-printer.component';
import { CaseFullAccessViewComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-full-access-view/case-full-access-view.component';

export const registered = true;

function printer(options: {
  response?: CasePrintDocument[] | null;
  failure?: Error;
  caseView?: Subject<CaseView> | BehaviorSubject<CaseView>;
} = {}) {
  const caseView = options.caseView ?? new BehaviorSubject(Object.assign(new CaseView(), { case_id: 'case-1' }));
  const response = options.response === undefined
    ? [{ name: 'Order', type: 'PDF', url: '/documents/order' }]
    : options.response;
  const getPrintDocuments = vi.fn(() => options.failure ? throwError(() => options.failure) : of(response));
  const error = vi.fn();
  const component = new CasePrinterComponent(...[
    { caseView }, { getPrintDocuments }, { error }
  ] as unknown as ConstructorParameters<typeof CasePrinterComponent>);
  return { component, caseView, getPrintDocuments, error };
}

describe('Case printer branch contracts', () => {
  afterEach(() => vi.restoreAllMocks());

  it('loads print documents for the active case and stops listening after destroy', () => {
    const caseView = new Subject<CaseView>();
    const { component, getPrintDocuments } = printer({ caseView });
    const firstCase = Object.assign(new CaseView(), { case_id: 'case-1' });
    component.ngOnInit();
    expect(component.isDataLoaded()).toBeFalsy();

    caseView.next(firstCase);

    expect(getPrintDocuments).toHaveBeenCalledExactlyOnceWith('case-1');
    expect(component.caseDetails).toBe(firstCase);
    expect(component.documents).toEqual([{ name: 'Order', type: 'PDF', url: '/documents/order' }]);
    expect(component.isDataLoaded()).toBe(true);

    component.ngOnDestroy();
    caseView.next(Object.assign(new CaseView(), { case_id: 'case-2' }));
    expect(getPrintDocuments).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a missing response', null],
    ['an empty response', []]
  ])('shows the no-documents message for %s', async (_description, response) => {
    const toPromise = Observable.prototype.toPromise;
    const requests: Promise<unknown>[] = [];
    vi.spyOn(Observable.prototype, 'toPromise').mockImplementation(function <T>(this: Observable<T>) {
      const request = toPromise.call(this);
      requests.push(request);
      return request;
    });
    const { component, error } = printer({ response: response as CasePrintDocument[] | null });

    component.ngOnInit();

    expect(error).toHaveBeenCalledExactlyOnceWith({ phrase: 'No documents to print' });
    await expect(requests[0]).resolves.toBeUndefined();
    expect(component.isDataLoaded()).toBeFalsy();
    component.ngOnDestroy();
  });

  it('shows the service error without leaving a rejected print promise', async () => {
    const toPromise = Observable.prototype.toPromise;
    const requests: Promise<unknown>[] = [];
    vi.spyOn(Observable.prototype, 'toPromise').mockImplementation(function <T>(this: Observable<T>) {
      const request = toPromise.call(this);
      requests.push(request);
      return request;
    });
    const { component, error } = printer({ failure: new Error('Print service unavailable') });

    component.ngOnInit();

    expect(error).toHaveBeenCalledExactlyOnceWith({ phrase: 'Print service unavailable' });
    await expect(requests[0]).resolves.toBeUndefined();
    component.ngOnDestroy();
  });

  it('is not loaded until both the case and document data exist', () => {
    const { component } = printer();

    expect(component.isDataLoaded()).toBeFalsy();
    component.caseDetails = Object.assign(new CaseView(), { case_id: 'case-1' });
    expect(component.isDataLoaded()).toBeFalsy();
    component.documents = [];
    expect(component.isDataLoaded()).toBe(true);
    component.ngOnDestroy();
  });

  it('does not navigate when a special viewer route has no rendered destination tab', () => {
    const navigate = vi.fn();
    const component = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails: { case_id: 'case-1', case_type: { id: 'T', jurisdiction: { id: 'J' } }, tabs: [] },
      location: { path: () => '/cases/case-details/J/T/case-1/roles-and-access' },
      router: { navigate },
      zone: { onStable: EMPTY },
      tabGroup: { _tabs: { toArray: () => [{ textLabel: 'Summary' }] }, selectedIndex: 0 },
      selectedTabIndex: 0
    }) as CaseFullAccessViewComponent;

    component.organiseTabPosition();

    expect(component.selectedTabIndex).toBe(0);
    expect(navigate).not.toHaveBeenCalled();
  });
});
