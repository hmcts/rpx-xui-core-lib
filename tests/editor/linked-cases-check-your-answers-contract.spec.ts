import { describe, expect, it, vi } from 'vitest';
import { CheckYourAnswersComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/check-your-answers/check-your-answers.component';
import { LinkedCasesPages } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/enums';

function component(service: Record<string, unknown>): CheckYourAnswersComponent {
  return new CheckYourAnswersComponent(
    service as never,
    { addTojourneyCollection: vi.fn() } as never
  );
}

describe('Linked-cases check-your-answers compatibility contract', () => {
  it('reconciles pending case references and separates linked and unlink rows', () => {
    const linkedCases = [
      { caseReference: '1111', unlink: false },
      { caseReference: '2222', unlink: false }
    ];
    const service = { linkedCases, casesToUnlink: ['2222'], isLinkedCasesEventTrigger: true };
    const instance = component(service);

    instance.ngOnInit();

    expect(linkedCases[1].unlink).toBe(true);
    expect(instance.linkedCases).toEqual([linkedCases[0]]);
    expect(instance.casesToUnlink).toEqual([linkedCases[1]]);
    expect(instance.linkedCasesTableCaption).toBe('Proposed case links');
  });

  it('uses the manage-links caption and keeps only selected unlink rows', () => {
    const retained = { caseReference: '1111', unlink: false };
    const removed = { caseReference: '2222', unlink: true };
    const instance = component({
      linkedCases: [retained, removed],
      casesToUnlink: [],
      isLinkedCasesEventTrigger: false
    });

    instance.ngOnInit();

    expect(instance.linkedCases).toEqual([retained]);
    expect(instance.casesToUnlink).toEqual([removed]);
    expect(instance.linkedCasesTableCaption).toBe('Linked cases');
  });

  it('marks edit mode and emits the previous-page navigation state', () => {
    const service = { linkedCases: [] as never[], casesToUnlink: [] as string[], isLinkedCasesEventTrigger: false, editMode: false };
    const instance = component(service);
    const emit = vi.spyOn(instance.linkedCasesStateEmitter, 'emit');

    instance.onChange();

    expect(service.editMode).toBe(true);
    expect(emit).toHaveBeenCalledWith({
      currentLinkedCasesPage: LinkedCasesPages.CHECK_YOUR_ANSWERS,
      navigateToPreviousPage: true,
      navigateToNextPage: true
    });
  });
});
