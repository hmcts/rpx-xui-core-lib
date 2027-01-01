import { describe, expect, it, vi } from 'vitest';
import { CaseDetails as SharedCaseDetails, Draft as SharedDraft } from '@hmcts/rpx-xui-core-lib/case/models';
import { CaseDetails as EditorCaseDetails, Draft as EditorDraft } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { SessionStorageService as SharedStorage } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { SessionStorageService as EditorStorage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseNotifier as EditorNotifier, CasesService as EditorCasesService, CaseAccessUtils, WizardPage, WizardPageField } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseNotifier as IndependentNotifier, CasesService as IndependentCasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DatePipe } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/utils/date.pipe';
import { FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { firstValueFrom, of, throwError } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { CaseNotifier } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case.notifier';
import { CasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/cases.service';
import { CaseView } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-view/case-view.model';
import { Jurisdiction } from '../../projects/core-lib/case/editor-source/lib/shared/domain/definition/jurisdiction.model';
import { JurisdictionService } from '../../projects/core-lib/case/editor-source/lib/shared/services/jurisdiction/jurisdiction.service';

export const registered = true;

describe('Case notifier migration contract', () => {
  it('shares existing Core case detail and draft model identities', () => {
    expect(EditorCaseDetails).toBe(SharedCaseDetails);
    expect(EditorDraft).toBe(SharedDraft);
    expect(EditorDraft.isDraft('DRAFT123')).toBe(true);
    expect(EditorDraft.stripDraftId('DRAFT123')).toBe('123');
  });
  it('shares the existing Core session storage injection token', () => {
    expect(EditorStorage).toBe(SharedStorage);
    TestBed.configureTestingModule({ providers: [SharedStorage] });
    expect(TestBed.inject(EditorStorage)).toBe(TestBed.inject(SharedStorage));
  });
  it('injects the date format translator into the moved pipe', () => {
    const translator = { translate: vi.fn().mockReturnValue('YYYY') };
    TestBed.configureTestingModule({ providers: [DatePipe, { provide: FormatTranslatorService, useValue: translator }] });
    expect(TestBed.inject(DatePipe).transform('2026-01-01', 'utc', 'yyyy')).toBe('2026');
    expect(translator.translate).toHaveBeenCalledExactlyOnceWith('yyyy');
  });
  it('exports the same injection tokens from both public entry points', () => {
    expect(EditorNotifier).toBe(IndependentNotifier);
    expect(EditorCasesService).toBe(IndependentCasesService);
    expect(CaseAccessUtils).toBeDefined();
    expect(WizardPage).toBeDefined();
    expect(WizardPageField).toBeDefined();
  });
  it('uses the existing CasesService injection token and a single notifier instance', () => {
    const loader = { getCaseViewV2: vi.fn().mockReturnValue(of({ tabs: [] })) };
    TestBed.configureTestingModule({ providers: [CaseNotifier, { provide: CasesService, useValue: loader }] });
    const notifier = TestBed.inject(CaseNotifier);
    expect(TestBed.inject(CaseNotifier)).toBe(notifier);
    notifier.fetchAndRefresh('123').subscribe();
    expect(loader.getCaseViewV2).toHaveBeenCalledExactlyOnceWith('123');
  });
  it('refreshes the cached case and emits its basic fields', async () => {
    const name = { id: 'caseNameHmctsInternal', field_type: { id: 'Text', type: 'Text' }, value: 'Example' };
    const location = { id: 'caseManagementLocation', field_type: { id: 'Complex', type: 'Complex' }, value: { baseLocation: 42 } };
    const both = { fields: [name, location] };
    const nameTab = { fields: [name] };
    const locationTab = { fields: [location] };
    const loader = { getCaseViewV2: vi.fn() };
    const notifier = new CaseNotifier(loader as unknown as ConstructorParameters<typeof CaseNotifier>[0]);
    const seen: CaseView[] = [];
    notifier.caseView.subscribe(value => seen.push(value));
    for (const [tabs, expectedName, expectedLocation] of [
      [[both], 'Example', location.value],
      [[nameTab, locationTab], 'Example', location.value],
      [[locationTab, nameTab], 'Example', location.value],
      [[both, { fields: [{ ...name, value: 'Later' }, name] }], 'Later', location.value],
      [[both, { fields: [{ ...name, value: null as string | null }] }], null, location.value],
      [[both, { fields: [{ ...location, value: null as typeof location.value | null }] }], 'Example', null]
    ] as const) {
      loader.getCaseViewV2.mockReturnValueOnce(of({ case_id: '123', tabs }));
      const result = await firstValueFrom(notifier.fetchAndRefresh('123'));
      expect(loader.getCaseViewV2).toHaveBeenCalledExactlyOnceWith('123');
      loader.getCaseViewV2.mockClear();
      expect(result instanceof CaseView).toBe(true);
      expect(result.basicFields).toEqual({ caseNameHmctsInternal: expectedName, caseManagementLocation: expectedLocation });
      expect(notifier.cachedCaseView).toBe(result);
      expect(seen[seen.length - 1]).toBe(result);
    }
    notifier.removeCachedCase();
    expect(notifier.cachedCaseView).toBeNull();
  });

  it('leaves basic fields undefined when the case has no fields', () => {
    const notifier = new CaseNotifier({ getCaseViewV2: () => of({ tabs: [] }) } as never);
    notifier.cachedCaseView = { tabs: [] } as CaseView;

    notifier.setBasicFields(notifier.cachedCaseView.tabs);

    expect(notifier.cachedCaseView.basicFields).toBeUndefined();
  });

  it('leaves basic fields undefined when multiple tabs contain unrelated fields', () => {
    const notifier = new CaseNotifier({ getCaseViewV2: () => of({ tabs: [] }) } as never);
    const tabs = [
      { id: 'other', fields: [{ id: 'unrelated', value: 'value' }] },
      { id: 'secondary', fields: [{ id: 'another-unrelated', value: 'another value' }] },
    ];
    notifier.cachedCaseView = { tabs } as unknown as CaseView;

    notifier.setBasicFields(tabs as never);

    expect(notifier.cachedCaseView.basicFields).toBeUndefined();
  });

  it('sets case name and a null location when only the case name field exists', () => {
    const notifier = new CaseNotifier({ getCaseViewV2: () => of({ tabs: [] }) } as never);
    const tabs = [{ id: 'overview', fields: [{ id: 'caseNameHmctsInternal', value: 'Example case' }] }];
    notifier.cachedCaseView = { tabs } as unknown as CaseView;

    notifier.setBasicFields(tabs as never);

    expect(notifier.cachedCaseView.basicFields).toEqual({ caseNameHmctsInternal: 'Example case', caseManagementLocation: null });
  });

  it('sets location and a null case name when only the location field exists', () => {
    const notifier = new CaseNotifier({ getCaseViewV2: () => of({ tabs: [] }) } as never);
    const location = { baseLocation: 22 };
    const tabs = [{ id: 'overview', fields: [{ id: 'caseManagementLocation', value: location }] }];
    notifier.cachedCaseView = { tabs } as unknown as CaseView;

    notifier.setBasicFields(tabs as never);

    expect(notifier.cachedCaseView.basicFields).toEqual({ caseNameHmctsInternal: null, caseManagementLocation: location });
  });

  it('propagates failed loads without replacing the last case', async () => {
    const error = new Error('case unavailable');
    const notifier = new CaseNotifier({ getCaseViewV2: () => throwError(() => error) } as unknown as ConstructorParameters<typeof CaseNotifier>[0]);
    const previous = Object.assign(new CaseView(), { case_id: 'old' });
    notifier.cachedCaseView = previous;
    const seen: CaseView[] = [];
    notifier.caseView.subscribe(value => seen.push(value));
    await expect(firstValueFrom(notifier.fetchAndRefresh('new'))).rejects.toBe(error);
    expect(notifier.cachedCaseView).toBe(previous);
    expect(seen.length).toBe(1);
  });

  it('recovers from a failed refresh and publishes the next successful case', async () => {
    const previous = Object.assign(new CaseView(), { case_id: 'old' });
    const recovered = { case_id: 'new', tabs: [{ fields: [] as never[] }] };
    const loader = {
      getCaseViewV2: vi.fn()
        .mockReturnValueOnce(throwError(() => new Error('temporarily unavailable')))
        .mockReturnValueOnce(of(recovered))
    };
    const notifier = new CaseNotifier(loader as unknown as ConstructorParameters<typeof CaseNotifier>[0]);
    notifier.cachedCaseView = previous;
    const seen: CaseView[] = [];
    notifier.caseView.subscribe(value => seen.push(value));

    await expect(firstValueFrom(notifier.fetchAndRefresh('new'))).rejects.toThrow('temporarily unavailable');
    const result = await firstValueFrom(notifier.fetchAndRefresh('new'));

    expect(result.case_id).toBe('new');
    expect(notifier.cachedCaseView).toBe(result);
    expect(seen.at(-1)).toBe(result);
    expect(loader.getCaseViewV2).toHaveBeenCalledTimes(2);
  });
  it('publishes an empty initial state and replaces it on each successful refresh', async () => {
    const first = { case_id: 'challenged', tabs: [{ fields: [] as never[] }] };
    const second = { case_id: 'standard', tabs: [{ fields: [] as never[] }] };
    const loader = {
      getCaseViewV2: vi.fn().mockReturnValueOnce(of(first)).mockReturnValueOnce(of(second))
    };
    const notifier = new CaseNotifier(loader as unknown as ConstructorParameters<typeof CaseNotifier>[0]);
    const seen: CaseView[] = [];
    notifier.caseView.subscribe(value => seen.push(value));

    expect(seen[0].case_id).toBeUndefined();
    await firstValueFrom(notifier.fetchAndRefresh('challenged'));
    await firstValueFrom(notifier.fetchAndRefresh('standard'));

    expect(seen.map(value => value.case_id)).toEqual([undefined, 'challenged', 'standard']);
    expect(notifier.cachedCaseView?.case_id).toBe('standard');
  });
});


describe('Jurisdiction selection migration contract', () => {
  it('retains current selection separately from non-replaying announcements', () => {
    const service = new JurisdictionService({} as ConstructorParameters<typeof JurisdictionService>[0]);
    const first = Object.assign(new Jurisdiction(), { id: 'first' });
    const second = Object.assign(new Jurisdiction(), { id: 'second' });
    const state = service.getSelectedJurisdiction();
    const selections: Jurisdiction[] = [];
    expect(state.getValue()).toBeNull();
    service.announceSelectedJurisdiction(first);
    expect(state.getValue()).toBe(first);
    service.selectedJurisdiction.subscribe(value => selections.push(value));
    expect(selections).toEqual([]);
    service.announceSelectedJurisdiction(second);
    expect(selections).toEqual([second]);
    expect(service.getSelectedJurisdiction()).toBe(state);
    expect(state.getValue()).toBe(second);
  });
});
