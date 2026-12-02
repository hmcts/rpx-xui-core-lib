import { FormControl, FormGroup } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { CaseFlagFieldState, CaseFlagFormFields } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { WriteCaseFlagFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/write-case-flag-field.component';

export const registered = true;

function writer(overrides: Partial<WriteCaseFlagFieldComponent> = {}): WriteCaseFlagFieldComponent {
  return Object.assign(Object.create(WriteCaseFlagFieldComponent.prototype), {
    caseFlagParentFormGroup: new FormGroup({
      [CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED]: new FormControl(false)
    }),
    ...overrides
  }) as WriteCaseFlagFieldComponent;
}

describe('Case flag final-step decisions', () => {
  it('finishes external support journeys after comments or an update', () => {
    const component = writer({ isDisplayContextParameterExternal: true });

    expect(component.canMoveToFinalReviewStage({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_COMMENTS
    } as never)).toBe(true);
    expect(component.canMoveToFinalReviewStage({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE
    } as never)).toBe(true);
    expect(component.canMoveToFinalReviewStage({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_STATUS
    } as never)).toBe(false);
  });

  it('uses the correct final step for internal v1, v2.1 and Welsh-update journeys', () => {
    const component = writer({ isDisplayContextParameterExternal: false, isDisplayContextParameter2Point1Enabled: false });
    expect(component.canMoveToFinalReviewStage({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_COMMENTS
    } as never)).toBe(true);

    component.isDisplayContextParameter2Point1Enabled = true;
    expect(component.canMoveToFinalReviewStage({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_STATUS
    } as never)).toBe(true);
    expect(component.canMoveToFinalReviewStage({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_COMMENTS
    } as never)).toBe(false);

    component.caseFlagParentFormGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)?.setValue(true);
    expect(component.canMoveToFinalReviewStage({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE
    } as never)).toBe(false);
    expect(component.canMoveToFinalReviewStage({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE_WELSH_TRANSLATION
    } as never)).toBe(true);
  });

  it('recognizes the last page for each create and manage journey version', () => {
    const component = writer({
      isDisplayContextParameterUpdate: false,
      isDisplayContextParameter2Point1Enabled: false,
      fieldState: CaseFlagFieldState.FLAG_COMMENTS
    });
    expect(component.isAtFinalState()).toBe(true);

    component.isDisplayContextParameter2Point1Enabled = true;
    expect(component.isAtFinalState()).toBe(false);
    component.fieldState = CaseFlagFieldState.FLAG_STATUS;
    expect(component.isAtFinalState()).toBe(true);

    component.isDisplayContextParameterUpdate = true;
    expect(component.isAtFinalState()).toBe(false);
    component.fieldState = CaseFlagFieldState.FLAG_UPDATE;
    expect(component.isAtFinalState()).toBe(true);
  });

  it('returns from comments to the interpreter step when the flag has no value list', () => {
    const onPageChange = vi.fn();
    const component = writer({
      fieldState: CaseFlagFieldState.FLAG_COMMENTS,
      journeyPageNumber: CaseFlagFieldState.FLAG_COMMENTS,
      journeyStartPageNumber: CaseFlagFieldState.FLAG_LOCATION,
      journeyPreviousPageNumber: 0,
      onPageChange
    });
    component.caseFlagParentFormGroup.get(CaseFlagFormFields.FLAG_TYPE)?.setValue({ listOfValues: null });

    component.previousPage();

    expect(component.fieldState).toBe(CaseFlagFieldState.FLAG_TYPE);
    expect(component.journeyPageNumber).toBe(CaseFlagFieldState.FLAG_LANGUAGE_INTERPRETER);
    expect(onPageChange).toHaveBeenCalledOnce();
  });
});
