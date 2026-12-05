import { FormControl, FormGroup } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { CaseFlagFieldState } from '../../projects/core-lib/case/flags-read/lib/case-flag/enums/write-case-flag-field.enum';
import { CaseFlagFormFields } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { UpdateFlagAddTranslationFormComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/update-flag/update-flag-add-translation-form/update-flag-add-translation-form.component';

export const registered = true;

describe('Case flag translation form', () => {
  const makeComponent = (values = {}) => {
    const journey = { journeyEndPageNumber: 4 };
    const multipage = {
      addTojourneyCollection: vi.fn(),
      getJourneyCollectionMainObject: () => journey
    };
    const selectedFlag = { flagDetailDisplay: { flagDetail: {
      otherDescription: 'Original description', otherDescription_cy: 'Disgrifiad',
      flagComment: 'Original comment', flagComment_cy: 'Sylw'
    } } };
    const formGroup = new FormGroup({
      selectedManageCaseLocation: new FormControl(selectedFlag),
      ...values
    });
    const component = new UpdateFlagAddTranslationFormComponent(multipage as never);
    component.formGroup = formGroup;
    return { component, formGroup, journey, selectedFlag };
  };

  it('restores the selected flag translations and balances the parent journey page', () => {
    const { component, formGroup, journey, selectedFlag } = makeComponent();

    component.ngOnInit();

    expect(component.selectedFlag).toBe(selectedFlag);
    expect(component.updateFlagAddTranslationTitle).toBeTruthy();
    expect(formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)?.value).toBe('Original description');
    expect(formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH)?.value).toBe('Disgrifiad');
    expect(formGroup.get(CaseFlagFormFields.COMMENTS)?.value).toBe('Original comment');
    expect(formGroup.get(CaseFlagFormFields.COMMENTS_WELSH)?.value).toBe('Sylw');
    expect(journey.journeyEndPageNumber).toBe(5);

    component.ngOnDestroy();
    expect(journey.journeyEndPageNumber).toBe(4);
  });

  it('reports all four overlength entries and does not advance the child journey', () => {
    const { component, formGroup } = makeComponent();
    component.ngOnInit();
    const tooLong = 'x'.repeat(201);
    formGroup.patchValue({
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION]: tooLong,
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH]: tooLong,
      [CaseFlagFormFields.COMMENTS]: tooLong,
      [CaseFlagFormFields.COMMENTS_WELSH]: tooLong
    } as never);
    const emit = vi.spyOn(component.caseFlagStateEmitter, 'emit');
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const childNext = vi.fn();
    component.childJourney = { next: childNext } as never;
    component.journeyEndPageNumber = 1;

    component.next();

    expect(component.errorMessages.map((error) => error.fieldId)).toEqual([
      CaseFlagFormFields.OTHER_FLAG_DESCRIPTION,
      CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH,
      CaseFlagFormFields.COMMENTS,
      CaseFlagFormFields.COMMENTS_WELSH
    ]);
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE_WELSH_TRANSLATION,
      selectedFlag: component.selectedFlag
    }));
    expect(scroll).toHaveBeenCalledWith(0, 0);
    expect(childNext).not.toHaveBeenCalled();
  });

  it('accepts the 200 character limit and advances after a clean submission', () => {
    const { component, formGroup } = makeComponent();
    component.ngOnInit();
    const atLimit = 'x'.repeat(200);
    formGroup.patchValue({
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION]: atLimit,
      [CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH]: atLimit,
      [CaseFlagFormFields.COMMENTS]: atLimit,
      [CaseFlagFormFields.COMMENTS_WELSH]: atLimit
    } as never);
    const childNext = vi.fn();
    component.childJourney = { next: childNext } as never;
    component.journeyEndPageNumber = 1;

    component.next();

    expect(component.errorMessages).toEqual([]);
    expect(childNext).toHaveBeenCalledOnce();
  });
});
