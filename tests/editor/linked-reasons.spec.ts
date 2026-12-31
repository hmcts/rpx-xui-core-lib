import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormArray, FormBuilder, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';
import { LinkCasesComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/link-cases/link-cases.component';
import { CasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/cases.service';
import type { LovRefDataByServiceModel, LovRefDataModel } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { WriteLinkedCasesFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/write-linked-cases-field.component';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services/linked-cases.service';
import { ValidatorsUtils } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/utils/validators.utils';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';
import { LinkedCasesErrorMessages } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/enums/write-linked-cases-field.enum';

@Pipe({ name: 'ccdCaseReference', standalone: false })
class CaseReferenceStub implements PipeTransform { transform(value: unknown) { return value; } }
@Pipe({ name: 'ccdLinkCasesReasonValue', standalone: false })
class LinkReasonStub implements PipeTransform { transform(value: unknown) { return value; } }

function createLinkCases(options: { hasNavigated?: boolean; editMode?: boolean; initialRefs?: string[]; initialLinks?: unknown[]; caseFieldValue?: unknown[]; linkedCases?: Array<{ caseReference: string }> } = {}) {
  const reasons = [
    { key: 'JOIN', value_en: 'Progressed', value_cy: 'Ymlaen', selected: true },
    { key: 'OTHER', value_en: 'Other', value_cy: 'Arall', selected: false }
  ];
  const service = {
    caseId: '9999-9999-9999-9999', caseName: 'Current case', storedCaseNumber: '1234 5678 1234 5678',
    linkCaseReasons: reasons, linkedCases: options.linkedCases ?? [],
    initialCaseLinkRefs: options.initialRefs ?? [], initialCaseLinks: options.initialLinks ?? [],
    caseFieldValue: options.caseFieldValue ?? [], hasNavigatedInJourney: options.hasNavigated ?? true,
    editMode: options.editMode ?? false, getCaseName: vi.fn(() => 'Proposed case')
  };
  const caseView = {
    case_id: '1234567812345678',
    case_type: { id: 'TYPE', name: 'Type', description: 'Type description', jurisdiction: { description: 'Tribunal' } },
    state: { name: 'Open', description: 'Open state' }
  };
  const casesService = { getCaseViewV2: vi.fn(() => of(caseView)) };
  const multipageComponentStateService = { addTojourneyCollection: vi.fn(), setJourneyState: vi.fn() };
  const component = new LinkCasesComponent(
    casesService as never, new FormBuilder(), new ValidatorsUtils(), service as never,
    multipageComponentStateService as never
  );
  component.ngOnInit();
  return { component, service, casesService, caseView, reasons };
}

export const registered = true;

describe('Linked case reasons migration contract', () => {
  it('labels case reference and comments and keeps form IDs unique', async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [LinkCasesComponent, CaseReferenceStub, LinkReasonStub],
      providers: [FormBuilder, ValidatorsUtils, { provide: CasesService, useValue: {} },
        { provide: LinkedCasesService, useValue: { caseId: '123', caseName: 'Case', linkCaseReasons: [], linkedCases: [], initialCaseLinks: [], caseFieldValue: [] } },
        { provide: MultipageComponentStateService, useValue: { addTojourneyCollection: () => {}, setJourneyState: () => {} } }],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    const fixture = TestBed.createComponent(LinkCasesComponent);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    fixture.componentInstance.showComments = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const reference = root.querySelector<HTMLInputElement>('[formControlName="caseNumber"]');
    const comments = root.querySelector<HTMLTextAreaElement>('[formControlName="otherDescription"]');
    expect(reference?.labels?.[0]?.textContent.trim()).toBe('Enter case reference');
    expect(comments?.labels?.[0]?.textContent.trim()).toBe('Comments');
    const ids = Array.from(root.querySelectorAll('[id]'), element => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(root.querySelectorAll('#caseNumber').length).toBe(1);
    fixture.destroy();
  });
  it('renders late linking reasons without losing entered details or a selected reason', async () => {
    const reason = (key: string, label: string): LovRefDataModel => ({
      category_key: 'CaseLinkingReasonCode', key, value_en: label, value_cy: label, hint_text_en: '',
      hint_text_cy: '', lov_order: 0, parent_category: '', parent_key: '', active_flag: 'Y'
    });
    const service = new LinkedCasesService({ getJurisdictions: () => of([]) } as never, {} as never);
    service.linkCaseReasons = [reason('OTHER', 'Other')];
    const response = new Subject<LovRefDataByServiceModel>();
    const journey = new MultipageComponentStateService();
    const writer = new WriteLinkedCasesFieldComponent(
      { getRDCommonDataApiUrl: () => '/refdata' } as never,
      { getRefData: () => response } as never,
      {} as never, service, {} as never, {} as never, journey
    );
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [LinkCasesComponent, CaseReferenceStub, LinkReasonStub],
      providers: [FormBuilder, ValidatorsUtils, { provide: CasesService, useValue: {} },
        { provide: LinkedCasesService, useValue: service },
        { provide: MultipageComponentStateService, useValue: journey }]
    }).compileComponents();
    writer.getLinkedCaseReasons('service');
    const fixture = TestBed.createComponent(LinkCasesComponent);
    try {
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const reference = root.querySelector<HTMLInputElement>('#width-20');
      await userEvent.fill(reference, '1234-5678-1234-5678');
      await userEvent.click(root.querySelector<HTMLInputElement>('#OTHER'));
      await fixture.whenStable();
      await userEvent.fill(root.querySelector<HTMLTextAreaElement>('#otherDescription'), 'Related proceedings');
      expect(root.querySelector('#JOIN')).toBeNull();

      response.next({ list_of_values: [reason('OTHER', 'Other'), reason('JOIN', 'Progressed')] });
      await fixture.whenStable();

      const checkboxes = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
      expect(checkboxes.map(({ id, checked }) => ({ id, checked }))).toEqual([
        { id: 'JOIN', checked: false }, { id: 'OTHER', checked: true }
      ]);
      expect(root.querySelector('#width-20')).toBe(reference);
      expect(reference.value).toBe('1234-5678-1234-5678');
      expect(root.querySelector<HTMLTextAreaElement>('#otherDescription').value).toBe('Related proceedings');
      await userEvent.click(checkboxes[0]);
      expect(fixture.componentInstance.getSelectedCaseReasons()).toEqual([
        { Reason: 'JOIN', OtherDescription: '' }, { Reason: 'OTHER', OtherDescription: 'Related proceedings' }
      ]);
    } finally {
      fixture.destroy();
      writer.ngOnDestroy();
    }
  });

  it('retains distinct display and CCD collection shapes for selected reasons', () => {
    const component = Object.create(LinkCasesComponent.prototype);
    component.linkCaseForm = new FormGroup({ reasonType: new FormControl([{ key: 'OTHER', value_en: 'Other', selected: true }, { key: 'IGNORED', selected: false }]), otherDescription: new FormControl('Details') });
    expect(component.getSelectedCaseReasons()).toEqual([{ Reason: 'OTHER', OtherDescription: 'Details' }]);
    expect(component.getSelectedCCDTypeCaseReason()).toEqual([{ value: { Reason: 'OTHER', OtherDescription: 'Details' } }]);
  });
  it('removes the selected case from all three journey lists', () => {
    const component = Object.create(LinkCasesComponent.prototype);
    component.selectedCases = [{ caseReference: 'A' }, { caseReference: 'B' }];
    component.linkedCasesService = {
      caseFieldValue: [{ value: { CaseReference: 'A' } }, { value: { CaseReference: 'B' } }],
      linkedCases: [{ caseReference: 'A' }, { caseReference: 'B' }]
    };
    component.onSelectedLinkedCaseRemove(0, 'A');
    expect(component.selectedCases).toEqual([{ caseReference: 'B' }]);
    expect(component.linkedCasesService.caseFieldValue).toEqual([{ value: { CaseReference: 'B' } }]);
    expect(component.linkedCasesService.linkedCases).toEqual([{ caseReference: 'B' }]);
  });

  it('removes only the focused proposed link by keyboard without submitting the form', async () => {
    const service = {
      hasNavigatedInJourney: true,
      linkedCases: [{ caseReference: 'A' }, { caseReference: 'B' }],
      caseFieldValue: [{ value: { CaseReference: 'A' } }, { value: { CaseReference: 'B' } }],
      initialCaseLinkRefs: [] as string[],
      linkCaseReasons: [] as string[]
    };
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [LinkCasesComponent, CaseReferenceStub, LinkReasonStub],
      providers: [FormBuilder, ValidatorsUtils, { provide: CasesService, useValue: {} },
        { provide: LinkedCasesService, useValue: service },
        MultipageComponentStateService]
    }).compileComponents();
    const fixture = TestBed.createComponent(LinkCasesComponent);
    const form = document.createElement('form');
    document.body.appendChild(form);
    form.appendChild(fixture.nativeElement);
    let submissions = 0;
    form.addEventListener('submit', event => { event.preventDefault(); submissions++; });
    try {
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const propose = Array.from(root.querySelectorAll('button')).find(button => button.textContent.includes('Propose case link'));
      propose.focus();
      await userEvent.keyboard('[Tab]');
      expect(document.activeElement).toBe(root.querySelector('[id="A"]'));
      await userEvent.keyboard('[Tab]');
      expect(document.activeElement).toBe(root.querySelector('[id="B"]'));
      await userEvent.keyboard('[Enter]');

      expect(fixture.componentInstance.selectedCases.map(link => link.caseReference)).toEqual(['A']);
      expect(service.linkedCases.map(link => link.caseReference)).toEqual(['A']);
      expect(service.caseFieldValue.map(link => link.value.CaseReference)).toEqual(['A']);
      expect(submissions).toBe(0);
    } finally {
      fixture.destroy();
      form.remove();
    }
  });

  it('hydrates case details and respects existing journey state when initialized', () => {
    const existing = { caseReference: '1111111111111111' };
    const resumed = createLinkCases({ hasNavigated: true, editMode: true, initialRefs: ['1111111111111111'], initialLinks: [existing] });
    expect(resumed.component.caseId).toBe('9999-9999-9999-9999');
    expect(resumed.component.caseName).toBe('Current case');
    expect(resumed.component.selectedCases).toEqual([]);
    expect(resumed.service.linkedCases).toEqual([]);

    const firstVisit = createLinkCases({ hasNavigated: false, initialLinks: [existing], caseFieldValue: [] });
    expect(firstVisit.service.linkedCases).toEqual([existing]);
  });

  it('toggles Other comments and reports reference and reason errors plus an Other description error', () => {
    const { component, reasons } = createLinkCases();
    component.toggleLinkCaseReasonOtherComments({ target: { value: 'Other', checked: true } });
    expect(reasons[1].selected).toBe(true);
    expect(component.showComments).toBe(true);
    component.linkCaseForm.controls.caseNumber.setValue('123');
    const reasonArray = component.linkCaseForm.controls.reasonType as FormArray;
    reasonArray.at(0).get('selected').setValue(false);
    reasonArray.at(1).get('selected').setValue(false);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    component.showErrorInfo();

    expect(component.caseNumberError).toBe(LinkedCasesErrorMessages.CaseNumberError);
    expect(component.caseReasonError).toBe(LinkedCasesErrorMessages.ReasonSelectionError);
    component.errorMessages = [];
    component.caseReasonError = null;
    reasonArray.at(1).get('selected').setValue(true);
    component.showErrorInfo();
    expect(component.caseReasonCommentsError).toBe(LinkedCasesErrorMessages.otherDescriptionError);
  });

  it('reports a case-reference error when no Other reason is configured', () => {
    const { component } = createLinkCases();
    component.linkCaseReasons = [{ key: 'JOIN', value_en: 'Progressed', value_cy: 'Ymlaen', selected: true } as never];
    component.linkCaseForm.controls.caseNumber.setValue('123');
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    expect(() => component.showErrorInfo()).not.toThrow();
    expect(component.caseNumberError).toBe(LinkedCasesErrorMessages.CaseNumberError);
    vi.restoreAllMocks();
  });

  it('keeps the case-number error visible on submit without looking up an invalid reference', () => {
    const { component, casesService } = createLinkCases();
    casesService.getCaseViewV2.mockReturnValue(throwError(() => new Error('lookup should not run')) as never);
    component.linkCaseForm.controls.caseNumber.setValue('');
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    component.submitCaseInfo();

    expect(casesService.getCaseViewV2).not.toHaveBeenCalled();
    expect(component.caseNumberError).toBe(LinkedCasesErrorMessages.CaseNumberError);
    expect(component.errorMessages).toContainEqual({
      title: 'dummy-case-number',
      description: LinkedCasesErrorMessages.CaseNumberError,
      fieldId: 'caseNumber'
    });
    expect(scroll).toHaveBeenCalledWith(0, 0);
    const invalid = createLinkCases();
    invalid.component.linkCaseForm.controls.caseNumber.setValue('16934389402343');
    invalid.component.submitCaseInfo();
    expect(invalid.component.caseNumberError).toBe(LinkedCasesErrorMessages.CaseNumberError);
    expect(invalid.component.selectedCases).toEqual([]);
    expect(invalid.casesService.getCaseViewV2).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('normalizes proposed and initial references before matching them', () => {
    const { component } = createLinkCases({ initialRefs: ['1234567812345678'] });
    expect(component.isCaseSelected([{ caseReference: '1234567812345678' } as never])).toBe(false);
    component.linkCaseForm.controls.caseNumber.setValue('1234-5678-1234-5678');
    expect(component.isCaseSelected([{ caseReference: '1234567812345678' } as never])).toBe(true);
    expect(component.isCaseInInitial(component.linkCaseForm.controls.caseNumber.value)).toBe(true);
    expect(component.isCaseInInitial('9999999999999999')).toBe(false);
    expect(component.isCaseInInitial('')).toBe(false);
    expect(component.isCaseInInitial(null as never)).toBe(false);
  });

  it('submits a valid proposed case and serializes display and CCD reasons', () => {
    const { component, service, casesService, caseView, reasons } = createLinkCases();
    component.linkCaseForm.controls.caseNumber.setValue('1234 5678 1234 5678');
    const reasonArray = component.linkCaseForm.controls.reasonType as FormArray;
    reasonArray.at(0).get('selected').setValue(true);

    component.submitCaseInfo();

    expect(casesService.getCaseViewV2).toHaveBeenCalledWith('1234567812345678');
    expect(service.caseFieldValue).toEqual([{ id: '1234567812345678', value: expect.objectContaining({
      CaseReference: caseView.case_id, CaseType: 'TYPE', ReasonForLink: [{ value: { Reason: 'JOIN', OtherDescription: '' } }]
    }) }]);
    expect(component.selectedCases[0]).toMatchObject({ caseReference: caseView.case_id, caseType: 'Type', caseService: 'Tribunal' });
    expect(reasons.every(reason => !reason.selected)).toBe(true);
    expect(component.linkCaseForm.controls.caseNumber.value).toBe('');
  });

  it('does not add the same proposed case twice when Propose is activated while lookup is pending', () => {
    const lookup = new Subject<typeof caseView>();
    const { component, service, casesService, caseView } = createLinkCases();
    const retry = new Subject<typeof caseView>();
    casesService.getCaseViewV2.mockReturnValueOnce(lookup as never).mockReturnValueOnce(retry as never);
    component.linkCaseForm.controls.caseNumber.setValue('1234567812345678');

    component.submitCaseInfo();
    component.submitCaseInfo();

    expect(casesService.getCaseViewV2).toHaveBeenCalledOnce();
    const editedReference = '2222333344445555';
    component.linkCaseForm.controls.caseNumber.setValue(editedReference);
    expect(component.isLookingUpCase).toBe(false);
    component.submitCaseInfo();
    component.submitCaseInfo();
    expect(casesService.getCaseViewV2).toHaveBeenCalledTimes(2);
    expect(casesService.getCaseViewV2).toHaveBeenLastCalledWith(editedReference);
    expect(component.isLookingUpCase).toBe(true);

    lookup.next(caseView);
    lookup.complete();
    expect(component.selectedCases).toEqual([]);
    expect(service.caseFieldValue).toEqual([]);
    expect(component.linkCaseForm.controls.caseNumber.value).toBe(editedReference);
    expect(component.isLookingUpCase).toBe(true);

    retry.next({ ...caseView, case_id: editedReference });
    expect(component.isLookingUpCase).toBe(false);
    expect(service.caseFieldValue[0]).toMatchObject({ value: { CaseReference: editedReference } });
    expect(component.selectedCases).toHaveLength(1);
    expect(service.caseFieldValue).toHaveLength(1);
  });

  it('ignores a case lookup response after the link journey component is destroyed', () => {
    const lookup = new Subject<typeof caseView>();
    const { component, service, casesService, caseView } = createLinkCases();
    casesService.getCaseViewV2.mockReturnValue(lookup as never);
    component.linkCaseForm.controls.caseNumber.setValue('1234567812345678');

    component.getCaseInfo();
    component.ngOnDestroy();
    lookup.next(caseView);
    lookup.complete();

    expect(service.caseFieldValue).toEqual([]);
    expect(component.selectedCases).toEqual([]);
  });

  it('reports a failed case lookup without adding a proposal', () => {
    const { component, casesService } = createLinkCases();
    casesService.getCaseViewV2.mockReturnValue(throwError(() => new Error('lookup failed')) as never);
    component.linkCaseForm.controls.caseNumber.setValue('1234567812345678');
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    component.getCaseInfo();

    expect(component.caseNumberError).toBe(LinkedCasesErrorMessages.CaseCheckAgainError);
    expect(component.selectedCases).toEqual([]);
    expect(component.errorMessages[0]).toMatchObject({ fieldId: 'caseNumber', description: LinkedCasesErrorMessages.CaseCheckAgainError });
    expect(scroll).toHaveBeenCalledWith(0, 0);
  });

  it('blocks advancing without a proposed case and persists selections when continuing', () => {
    const { component, service } = createLinkCases();
    const emitted = vi.spyOn(component.linkedCasesStateEmitter, 'emit');
    component.linkCaseForm.controls.caseNumber.setValue('1234 5678 1234 5678');
    component.onNext();
    expect(component.noSelectedCaseError).toBe(LinkedCasesErrorMessages.CaseSelectionError);
    expect(emitted).toHaveBeenLastCalledWith(expect.objectContaining({ navigateToNextPage: false }));

    const proposed = { caseReference: '1234567812345678' } as never;
    component.selectedCases = [proposed];
    component.onNext();
    expect(service.storedCaseNumber).toBe('1234 5678 1234 5678');
    expect(service.linkedCases).toEqual([proposed]);
    expect(component.noSelectedCaseError).toBeNull();
    expect(emitted).toHaveBeenLastCalledWith(expect.objectContaining({ navigateToNextPage: true }));
  });

  it('keeps a direct Next action on the current page until the selection exists', () => {
    const { component } = createLinkCases();
    const continueJourney = vi.fn();
    component.journeyPageNumber = 0;
    component.journeyEndPageNumber = 1;
    component.childJourney = { next: continueJourney } as never;

    component.next();
    expect(component.noSelectedCaseError).toBe(LinkedCasesErrorMessages.CaseSelectionError);
    expect(continueJourney).not.toHaveBeenCalled();

    component.selectedCases = [{ caseReference: '1234567812345678' } as never];
    component.next();
    expect(continueJourney).toHaveBeenCalledOnce();
  });

  it('does not treat another case reference as the selected case', () => {
    const { component } = createLinkCases();
    component.linkCaseForm.controls.caseNumber.setValue('8765432187654321');
    expect(component.isCaseSelected([{ caseReference: '1234567812345678' } as never])).toBe(false);
  });

  it('retains selected cases on destroy and clears stale form errors before a new proposal', () => {
    const { component, service } = createLinkCases();
    const selected = { caseReference: 'A' } as never;
    component.selectedCases = [selected];
    component.ngOnDestroy();
    expect(service.linkedCases).toEqual([selected]);
    component.errorMessages = [{ title: 'old', description: 'old error' }];
    component.linkCaseForm.controls.caseNumber.setValue('invalid');
    component.submitCaseInfo();
    expect(component.errorMessages.some(error => error.title === 'old')).toBe(false);
  });

  it('filters already persisted links from the proposed edit list and rejects an overlong Other description', () => {
    const existing = { caseReference: '1111111111111111' };
    const proposed = { caseReference: '2222222222222222' };
    const { component, reasons } = createLinkCases({
      editMode: true, initialRefs: [existing.caseReference], linkedCases: [existing, proposed]
    });
    expect(component.selectedCases).toEqual([proposed]);
    component.toggleLinkCaseReasonOtherComments({ target: { value: 'Other', checked: true } });
    const reasonArray = component.linkCaseForm.controls.reasonType as FormArray;
    reasonArray.at(0).get('selected').setValue(false);
    reasonArray.at(1).get('selected').setValue(true);
    component.linkCaseForm.controls.otherDescription.setValue('x'.repeat(101));
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    component.showErrorInfo();

    expect(component.caseReasonCommentsError).toBe(LinkedCasesErrorMessages.otherDescriptionMaxLengthError);
    expect(reasons[1].selected).toBe(true);
  });

  it('rejects references that are already proposed, linked, initial or the current case', () => {
    const duplicate = createLinkCases();
    duplicate.component.linkCaseForm.controls.caseNumber.setValue('1234-5678-1234-5678');
    duplicate.component.selectedCases = [{ caseReference: '1234567812345678' } as never];
    duplicate.component.showErrorInfo();
    expect(duplicate.component.caseSelectionError).toBe(LinkedCasesErrorMessages.CaseProposedError);

    const linked = createLinkCases();
    linked.component.linkCaseForm.controls.caseNumber.setValue('1234567812345678');
    linked.service.linkedCases = [{ caseReference: '1234567812345678' }];
    linked.component.showErrorInfo();
    expect(linked.component.caseSelectionError).toBe(LinkedCasesErrorMessages.CasesLinkedError);

    const initial = createLinkCases({ initialRefs: ['1234567812345678'] });
    initial.component.linkCaseForm.controls.caseNumber.setValue('1234567812345678');
    initial.component.showErrorInfo();
    expect(initial.component.caseSelectionError).toBe(LinkedCasesErrorMessages.CasesLinkedError);

    const sameCase = createLinkCases();
    sameCase.component.linkCaseForm.controls.caseNumber.setValue('9999-9999-9999-9999');
    sameCase.component.showErrorInfo();
    expect(sameCase.component.errorMessages.at(-1)?.description).toBe(LinkedCasesErrorMessages.ProposedCaseWithIn);
  });

});
