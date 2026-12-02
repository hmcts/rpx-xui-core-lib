import { Router } from '@angular/router';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services/linked-cases.service';
import { BeforeYouStartComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/before-you-start/before-you-start.component';
import { LinkedCasesState } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/domain';
import { LinkedCasesPages } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/enums';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';
import { ErrorMessage } from '../../projects/core-lib/case/editor-source/lib/shared/domain';
import { describe, expect, it, vi } from 'vitest';

export const registered = true;

type LinkValue = { id: string };
type LinkRecord = { caseReference: string };

function createComponent(overrides: Partial<{
  isLinkedCasesEventTrigger: boolean;
  serverLinkedApiError: { id: string; message: string } | null;
  caseFieldValue: LinkValue[];
  initialCaseLinks: LinkRecord[];
  initialCaseLinkRefs: string[];
  casesToUnlink: LinkValue[];
  linkedCases: LinkRecord[];
  hasContinuedFromStart: boolean;
}> = {}) {
  const linkedCasesService = Object.assign({
    isLinkedCasesEventTrigger: true,
    serverLinkedApiError: null,
    caseFieldValue: [] as LinkValue[],
    initialCaseLinks: [] as LinkRecord[],
    initialCaseLinkRefs: [] as string[],
    casesToUnlink: [] as LinkValue[],
    linkedCases: [] as LinkRecord[],
    hasContinuedFromStart: false,
    caseDetails: { case_type: { jurisdiction: { id: 'CIVIL' }, id: 'CIVIL' } },
    caseId: 'CASE-123'
  }, overrides) as unknown as LinkedCasesService;
  const router = { navigate: vi.fn().mockResolvedValue(true) };
  const component = new BeforeYouStartComponent(
    router as unknown as Router,
    linkedCasesService,
    new MultipageComponentStateService()
  );
  return { component, linkedCasesService, router };
}

describe('Linked cases introduction coverage contracts', () => {
  it('drops stale server links when the persisted and submitted link counts differ', () => {
    const { linkedCasesService } = createComponent({
      caseFieldValue: [{ id: 'CASE-KEEP' }],
      casesToUnlink: [{ id: 'CASE-REMOVE' }],
      linkedCases: [
        { caseReference: 'CASE-KEEP' },
        { caseReference: 'CASE-REMOVE' },
        { caseReference: 'CASE-STALE' }
      ]
    });

    expect(linkedCasesService.linkedCases).toEqual([{ caseReference: 'CASE-KEEP' }]);
    expect(linkedCasesService.initialCaseLinkRefs).toEqual(['CASE-KEEP']);
    expect(linkedCasesService.initialCaseLinks).toEqual([{ caseReference: 'CASE-KEEP' }]);
  });

  it('keeps the complete server link snapshot when its count matches persisted and pending removals', () => {
    const existing = [{ caseReference: 'CASE-KEEP' }, { caseReference: 'CASE-REMOVE' }];
    const { linkedCasesService } = createComponent({
      initialCaseLinks: [{ caseReference: 'CASE-KEEP' }, { caseReference: 'CASE-REMOVE' }],
      caseFieldValue: [{ id: 'CASE-KEEP' }],
      casesToUnlink: [{ id: 'CASE-REMOVE' }],
      linkedCases: existing
    });

    expect(linkedCasesService.linkedCases).toBe(existing);
    expect(linkedCasesService.initialCaseLinks).toBe(existing);
    expect(linkedCasesService.initialCaseLinkRefs).toEqual(['CASE-KEEP', 'CASE-REMOVE']);
  });

  it('captures persisted field references when the server has no linked-case projection', () => {
    const { linkedCasesService } = createComponent({
      caseFieldValue: [{ id: 'CASE-1' }, { id: 'CASE-2' }]
    });

    expect(linkedCasesService.initialCaseLinkRefs).toEqual(['CASE-1', 'CASE-2']);
    expect(linkedCasesService.linkedCases).toEqual([]);
  });

  it('preserves the captured baseline when returning to the introduction after continuing', () => {
    const initialCaseLinks = [{ caseReference: 'CASE-ORIGINAL' }];
    const initialCaseLinkRefs = ['CASE-ORIGINAL'];
    const { linkedCasesService } = createComponent({
      caseFieldValue: [{ id: 'CASE-1' }],
      initialCaseLinks,
      initialCaseLinkRefs,
      linkedCases: [],
      hasContinuedFromStart: true
    });

    expect(linkedCasesService.initialCaseLinks).toBe(initialCaseLinks);
    expect(linkedCasesService.initialCaseLinkRefs).toBe(initialCaseLinkRefs);
    expect(linkedCasesService.initialCaseLinkRefs).toEqual(['CASE-ORIGINAL']);
  });

  it('emits the before-you-start state and advances when validation is clear or not supplied', () => {
    const scenarios: Array<ErrorMessage[] | undefined> = [[], undefined];
    for (const errorMessages of scenarios) {
      const { component, linkedCasesService } = createComponent();
      const childNext = vi.fn();
      const states: LinkedCasesState[] = [];
      component.linkedCasesStateEmitter.subscribe((state) => states.push(state));
      component.journeyEndPageNumber = 1;
      component.childJourney = { next: childNext } as never;
      component.errorMessages = errorMessages as never;

      component.next();

      expect(linkedCasesService.hasContinuedFromStart).toBe(true);
      expect(states).toEqual([{
        currentLinkedCasesPage: LinkedCasesPages.BEFORE_YOU_START,
        errorMessages,
        navigateToNextPage: true
      }]);
      expect(childNext).toHaveBeenCalledOnce();
    }
  });

  it('emits validation errors but keeps the introduction active until they are cleared', () => {
    const { component } = createComponent();
    const childNext = vi.fn();
    const states: LinkedCasesState[] = [];
    const errorMessages = [{ title: 'Reference required', fieldId: 'case', description: 'Choose a case.' }];
    component.linkedCasesStateEmitter.subscribe((state) => states.push(state));
    component.journeyEndPageNumber = 1;
    component.childJourney = { next: childNext } as never;
    component.errorMessages = errorMessages;

    component.next();

    expect(states[0]).toMatchObject({ currentLinkedCasesPage: LinkedCasesPages.BEFORE_YOU_START, errorMessages });
    expect(childNext).not.toHaveBeenCalled();
  });
});
