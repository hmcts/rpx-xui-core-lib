import { describe, expect, it, vi } from 'vitest';
import { CaseEditPageComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-page/case-edit-page.component';

export const registered = true;

describe('Case edit previous-page state contracts', () => {
  it.each([
    ['no active page number', undefined, false],
    ['an active page number', 2, true]
  ])('only moves the wizard state when %s exists', async (_description, pageNumber, shouldMove) => {
    const previousStep = vi.fn();
    const focus = vi.fn();
    const component = Object.assign(Object.create(CaseEditPageComponent.prototype), {
      clearValidationErrors: vi.fn(),
      buildCaseEventData: vi.fn(() => ({ event_data: { saved: true } })),
      updateFormData: vi.fn(),
      previous: vi.fn().mockResolvedValue(true),
      getPageNumber: vi.fn(() => pageNumber),
      previousStep,
      focusService: { focus }
    }) as CaseEditPageComponent;

    await component.toPreviousPage();

    expect(component.updateFormData).toHaveBeenCalledWith({ data: { saved: true }, event_data: { saved: true } });
    expect(previousStep).toHaveBeenCalledTimes(shouldMove ? 1 : 0);
    expect(focus).toHaveBeenCalledOnce();
  });
});
