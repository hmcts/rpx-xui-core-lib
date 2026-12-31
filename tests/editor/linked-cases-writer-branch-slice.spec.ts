import { FormControl, FormGroup } from '@angular/forms';
import type { Router } from '@angular/router';
import {
  CaseEditDataService, LinkedCasesEventTriggers, LinkedCasesPages, MultipageComponentStateService, WriteLinkedCasesFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { LinkedCasesService } from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';
import type { AbstractAppConfig, CasesService, CaseView } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { CommonDataService, JurisdictionService, LovRefDataModel, ServiceOrg } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

function setup(trigger = LinkedCasesEventTriggers.MANAGE_CASE_LINKS) {
  const editData = new CaseEditDataService();
  const journey = new MultipageComponentStateService();
  const caseView = { case_id: 'CASE-A', case_type: { id: 'CIVIL' }, tabs: [] } as CaseView;
  const getCaseViewV2 = vi.fn<CasesService['getCaseViewV2']>(() => of(caseView));
  const getRefData = vi.fn<CommonDataService['getRefData']>(() => of({ list_of_values: [] }));
  const getServiceOrgData = vi.fn<CommonDataService['getServiceOrgData']>(() => of([]));
  const linked = new LinkedCasesService({ getJurisdictions: () => of([]) } as JurisdictionService, null);
  const navigate = vi.fn<Router['navigate']>().mockResolvedValue(true);
  const writer = new WriteLinkedCasesFieldComponent(
    { getRDCommonDataApiUrl: () => '/reference-data' } as AbstractAppConfig,
    { getRefData, getServiceOrgData } as unknown as CommonDataService,
    { getCaseViewV2 } as unknown as CasesService,
    linked,
    editData,
    { url: '/cases/CASE-A/trigger/manage-links', navigate } as unknown as Router,
    journey
  );
  const editForm = new FormGroup({ data: new FormGroup({ caseLinks: new FormControl([]) }) });
  writer.formGroup = new FormGroup({ caseLinks: new FormControl([]) });
  editData.setCaseEventTriggerName(trigger);
  editData.setCaseEditForm(editForm);
  // Prevent this fixture from changing the browser runner's navigation history.
  vi.spyOn(writer, 'addState').mockImplementation(() => {});
  return { writer, editData, editForm, journey, linked, getCaseViewV2, getRefData, getServiceOrgData, caseView, navigate };
}

describe('Linked cases writer recovery contracts', () => {
  let mounted: WriteLinkedCasesFieldComponent | undefined;

  afterEach(() => {
    mounted?.ngOnDestroy();
    mounted = undefined;
  });

  it('waits for case details before loading existing links', () => {
    const { writer, editData, linked, getCaseViewV2, caseView } = setup();
    mounted = writer;
    writer.ngOnInit();
    expect(getCaseViewV2).not.toHaveBeenCalled();

    editData.setCaseDetails(caseView);

    expect(getCaseViewV2).toHaveBeenCalledExactlyOnceWith('CASE-A');
    expect(linked.caseDetails).toBe(caseView);
    expect(writer.linkedCasesPage).toBe(LinkedCasesPages.NO_LINKED_CASES);
  });

  it('loads the organisation and linking reasons after the case type arrives', () => {
    const { writer, editData, getServiceOrgData, getRefData, linked, caseView } = setup();
    getServiceOrgData.mockReturnValue(of([{ service_code: 'CIVIL-SVC' } as ServiceOrg]));
    const appeal = { key: 'CLRC001', value_en: 'Appeal', value_cy: 'Apêl' } as LovRefDataModel;
    getRefData.mockReturnValue(of({ list_of_values: [appeal] }));
    mounted = writer;

    writer.ngOnInit();
    expect(getServiceOrgData).not.toHaveBeenCalled();
    expect(getRefData).not.toHaveBeenCalled();

    editData.setCaseDetails(caseView);

    expect(getServiceOrgData).toHaveBeenCalledExactlyOnceWith('refdata/location/orgServices?ccdCaseType=CIVIL');
    expect(getRefData).toHaveBeenCalledExactlyOnceWith('/reference-data/lov/categories/CaseLinkingReasonCode?serviceId=CIVIL-SVC');
    expect(linked.linkCaseReasons).toEqual([appeal]);

    editData.setCaseDetails({ ...caseView });
    expect(getServiceOrgData).toHaveBeenCalledOnce();
  });

  it('looks up the already loaded case type and cancels its pending response when destroyed', () => {
    const { writer, editData, getServiceOrgData, getRefData, caseView } = setup();
    const ongoing = new Subject<ServiceOrg[]>();
    getServiceOrgData.mockReturnValue(ongoing);
    editData.setCaseDetails(caseView);
    mounted = writer;

    writer.ngOnInit();
    expect(getServiceOrgData).toHaveBeenCalledExactlyOnceWith('refdata/location/orgServices?ccdCaseType=CIVIL');

    writer.ngOnDestroy();
    mounted = undefined;
    ongoing.next([{ service_code: 'CIVIL-SVC' } as ServiceOrg]);
    expect(getRefData).not.toHaveBeenCalled();
  });

  it('does not start reference data when the case details arrive after destruction', () => {
    const { writer, editData, getServiceOrgData, caseView } = setup();
    mounted = writer;
    writer.ngOnInit();

    writer.ngOnDestroy();
    mounted = undefined;
    editData.setCaseDetails(caseView);

    expect(getServiceOrgData).not.toHaveBeenCalled();
  });

  it('resumes check answers with the selected unlink applied and the original links still available', () => {
    const { writer, editData, editForm, journey, linked, caseView } = setup();
    const originalLinks = [
      { id: 'CASE-B', value: { CaseReference: 'CASE-B' } },
      { id: 'CASE-C', value: { CaseReference: 'CASE-C' } },
      { id: 'CASE-D', value: { CaseReference: 'CASE-D' } }
    ];
    linked.cameFromFinalStep = true;
    linked.cachedFieldValues = originalLinks;
    linked.caseFieldValue = originalLinks.slice(1);
    linked.linkedCases = [{ caseReference: 'CASE-C', unlink: true }] as LinkedCasesService['linkedCases'];
    editData.setCaseDetails(caseView);
    const finalStep = vi.fn<(value: boolean) => void>();
    const subscription = editData.caseIsLinkedCasesJourneyAtFinalStep$.subscribe(finalStep);
    mounted = writer;

    try {
      writer.ngOnInit();

      expect(writer.linkedCasesPage).toBe(LinkedCasesPages.CHECK_YOUR_ANSWERS);
      expect(writer.isFinished()).toBe(true);
      expect(journey.isAtStart).toBe(false);
      expect(finalStep.mock.calls).toEqual([[null], [false], [true]]);
      expect(writer.formGroup.get('caseLinks')?.value).toEqual([originalLinks[2]]);
      expect(editForm.get('data.caseLinks')?.value).toEqual([originalLinks[2]]);
      expect(linked.cachedFieldValues).toBe(originalLinks);
      expect(originalLinks.map(link => link.id)).toEqual(['CASE-B', 'CASE-C', 'CASE-D']);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('clears a stale validation message without changing pages when the child reports no errors', () => {
    const { writer, editData } = setup();
    writer.linkedCasesPage = LinkedCasesPages.UNLINK_CASE;
    const previousError = { id: 'unlink', message: 'Select a case to unlink before continuing' };
    editData.setFormValidationErrors([previousError]);
    const errors = vi.fn();
    const subscription = editData.caseFormValidationErrors$.subscribe(errors);

    try {
      writer.onLinkedCasesStateEmitted({
        currentLinkedCasesPage: LinkedCasesPages.UNLINK_CASE, navigateToNextPage: false, errorMessages: []
      });

      expect(errors.mock.calls.map(([value]) => value)).toEqual([[previousError], []]);
      expect(writer.linkedCasesPage).toBe(LinkedCasesPages.UNLINK_CASE);
      expect(writer.addState).not.toHaveBeenCalled();
    } finally {
      subscription.unsubscribe();
    }
  });

  it('uses the ordered linking reasons returned by refdata without adding a missing Other option', () => {
    const { writer, linked, getRefData } = setup();
    const first = { key: 'CLRC001', value_en: 'Appeal', value_cy: 'Apêl' } as LovRefDataModel;
    const last = { key: 'CLRC002', value_en: 'Transfer', value_cy: 'Trosglwyddo' } as LovRefDataModel;
    getRefData.mockReturnValue(of({ list_of_values: [last, first] }));

    writer.getLinkedCaseReasons('CIVIL');

    expect(getRefData).toHaveBeenCalledExactlyOnceWith('/reference-data/lov/categories/CaseLinkingReasonCode?serviceId=CIVIL');
    expect(linked.linkCaseReasons).toEqual([first, last]);
  });

  it('returns from unlink answers through selection to the start without leaving the case', () => {
    const { writer, journey, navigate } = setup();
    writer.linkedCasesPage = LinkedCasesPages.CHECK_YOUR_ANSWERS;
    writer.journeyPageNumber = LinkedCasesPages.CHECK_YOUR_ANSWERS;

    writer.handleBackButton(new Event('popstate', { cancelable: true }));
    expect(writer.linkedCasesPage).toBe(LinkedCasesPages.UNLINK_CASE);
    expect(journey.isAtStart).toBe(false);

    writer.handleBackButton(new Event('popstate', { cancelable: true }));
    expect(writer.linkedCasesPage).toBe(LinkedCasesPages.BEFORE_YOU_START);
    expect(journey.isAtStart).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('returns from link selection to the introduction without opening another route', () => {
    const { writer, linked, journey, navigate } = setup();
    linked.isLinkedCasesEventTrigger = true;
    writer.linkedCasesPage = LinkedCasesPages.LINK_CASE;
    writer.journeyPageNumber = LinkedCasesPages.LINK_CASE;

    writer.handleBackButton(new Event('popstate', { cancelable: true }));

    expect(writer.linkedCasesPage).toBe(LinkedCasesPages.BEFORE_YOU_START);
    expect(journey.isAtStart).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });
});
