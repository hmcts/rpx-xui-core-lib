import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { CaseFlagFieldState } from '../../projects/core-lib/case/flags-read/lib/case-flag/enums/write-case-flag-field.enum';
import {
  CaseFlagFormFields, UpdateFlagAddTranslationErrorMessage
} from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services';
import { UpdateFlagAddTranslationFormComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/update-flag/update-flag-add-translation-form/update-flag-add-translation-form.component';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

function savedFlag(flagCode: string) {
  return { flagDetailDisplay: { flagDetail: {
    flagCode,
    otherDescription: 'Original description', otherDescription_cy: 'Disgrifiad',
    flagComment: 'Original comment', flagComment_cy: 'Sylw',
    flagUpdateComment: 'Original status reason', flagUpdateComment_cy: 'Rheswm gwreiddiol'
  } } };
}

async function configureTranslationForm() {
  const journey = { journeyEndPageNumber: 4 };
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [UpdateFlagAddTranslationFormComponent, TranslateStub],
    providers: [{
      provide: MultipageComponentStateService,
      useValue: { addTojourneyCollection: vi.fn(), getJourneyCollectionMainObject: () => journey }
    }]
  }).compileComponents();
}

function renderTranslationForm(selectedFlag: ReturnType<typeof savedFlag> | null) {
  const formGroup: FormGroup = new FormGroup({ selectedManageCaseLocation: new FormControl(selectedFlag) });
  const fixture = TestBed.createComponent(UpdateFlagAddTranslationFormComponent);
  fixture.componentRef.setInput('formGroup', formGroup);
  fixture.detectChanges();
  return { fixture, formGroup };
}

describe('Case flag translation form', () => {
  const makeComponent = (values = {}) => {
    const journey = { journeyEndPageNumber: 4 };
    const multipage = {
      addTojourneyCollection: vi.fn(),
      getJourneyCollectionMainObject: () => journey
    };
    const selectedFlag = savedFlag('OT0001');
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
    expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.value).toBe('Original status reason');
    expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)?.value).toBe('Rheswm gwreiddiol');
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

  it('renders all four translation fields and their character-limit errors at 201 but not 200', async () => {
    await configureTranslationForm();
    const { fixture } = renderTranslationForm(savedFlag('OT0001'));

    const fields = [
      CaseFlagFormFields.OTHER_FLAG_DESCRIPTION,
      CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH,
      CaseFlagFormFields.COMMENTS,
      CaseFlagFormFields.COMMENTS_WELSH
    ];
    const errorIds = [
      '#add-translation-other-flag-description-char-limit-error',
      '#add-translation-other-flag-description-welsh-char-limit-error',
      '#add-translation-flag-comments-char-limit-error',
      '#add-translation-flag-comments-welsh-char-limit-error'
    ];
    const textareas = (Array.from(fixture.nativeElement.querySelectorAll('textarea')) as HTMLTextAreaElement[])
      .filter(textarea => fields.some(field => field === textarea.id));
    expect(textareas.map(textarea => textarea.name)).toEqual(fields);
    expect(textareas.map(textarea => textarea.id)).toEqual(fields);

    for (const textarea of textareas) {
      textarea.value = 'x'.repeat(201);
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }
    fixture.detectChanges();
    fixture.componentInstance.onNext();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();

    for (const [index, id] of errorIds.entries()) {
      expect(fixture.nativeElement.querySelector(id)?.textContent)
        .toContain(index < 2
          ? UpdateFlagAddTranslationErrorMessage.DESCRIPTION_CHAR_LIMIT_EXCEEDED
          : UpdateFlagAddTranslationErrorMessage.COMMENTS_CHAR_LIMIT_EXCEEDED);
    }

    for (const textarea of textareas) {
      textarea.value = 'x'.repeat(200);
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }
    fixture.detectChanges();
    fixture.componentInstance.onNext();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.govuk-error-message')).toHaveLength(0);
    fixture.destroy();
  });

  it('renders and validates both status reason translation inputs', async () => {
    await configureTranslationForm();
    const { fixture, formGroup } = renderTranslationForm(savedFlag('FL1'));
    try {
      const root = fixture.nativeElement as HTMLElement;
      const fields = [
        { name: CaseFlagFormFields.STATUS_CHANGE_REASON, label: 'Reason for change' },
        { name: CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH, label: 'Reason for change (Welsh)' }
      ];
      for (const { name, label } of fields) {
        expect(root.querySelector(`label[for="${name}"]`)?.textContent).toBe(label);
        const input = root.querySelector<HTMLTextAreaElement>(`#${name}`)!;
        expect(input.name).toBe(name);
        input.value = 'x'.repeat(201);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        expect(formGroup.get(name)?.value).toBe(input.value);
      }
      fixture.componentInstance.onNext();
      fixture.changeDetectorRef.detectChanges();

      expect(fixture.componentInstance.errorMessages.map(error => error.fieldId)).toEqual(fields.map(field => field.name));
      expect(root.querySelector('#add-translation-status-reason-error')).not.toBeNull();
      expect(root.querySelector('#add-translation-status-reason-welsh-error')).not.toBeNull();
    } finally {
      fixture.destroy();
    }
  });

  it('covers all six translation fields and the 200 character boundary', async () => {
    await configureTranslationForm();
    const { fixture, formGroup } = renderTranslationForm(savedFlag('OT0001'));
    try {
      const fields = [
        CaseFlagFormFields.OTHER_FLAG_DESCRIPTION,
        CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH,
        CaseFlagFormFields.COMMENTS,
        CaseFlagFormFields.COMMENTS_WELSH,
        CaseFlagFormFields.STATUS_CHANGE_REASON,
        CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH
      ];
      const root = fixture.nativeElement as HTMLElement;
      const textareas = Array.from(root.querySelectorAll('textarea')) as HTMLTextAreaElement[];
      expect(textareas.map(({ id, name }) => [id, name])).toEqual(fields.map(field => [field, field]));

      for (const field of fields) {
        const textarea = root.querySelector<HTMLTextAreaElement>(`#${field}`)!;
        textarea.value = 'x'.repeat(201);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        expect(formGroup.get(field)?.value).toBe(textarea.value);
      }
      fixture.componentInstance.onNext();
      fixture.changeDetectorRef.detectChanges();
      expect(fixture.componentInstance.errorMessages.map(error => error.fieldId)).toEqual(fields);

      for (const field of fields) {
        const textarea = root.querySelector<HTMLTextAreaElement>(`#${field}`)!;
        textarea.value = 'x'.repeat(200);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
      fixture.componentInstance.onNext();
      fixture.changeDetectorRef.detectChanges();
      expect(fixture.componentInstance.errorMessages).toEqual([]);
    } finally {
      fixture.destroy();
    }
  });

  it('hides both Other description fields for a different flag or no selection', async () => {
    await configureTranslationForm();
    for (const selectedFlag of [savedFlag('FL1'), null]) {
      const { fixture } = renderTranslationForm(selectedFlag);
      try {
        const root = fixture.nativeElement as HTMLElement;
        expect(Array.from(root.querySelectorAll('textarea'), textarea => textarea.id)).toEqual([
          CaseFlagFormFields.COMMENTS,
          CaseFlagFormFields.COMMENTS_WELSH,
          ...(selectedFlag ? [CaseFlagFormFields.STATUS_CHANGE_REASON, CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH] : [])
        ]);
        expect(root.querySelector(`label[for="${CaseFlagFormFields.OTHER_FLAG_DESCRIPTION}"]`)).toBeNull();
        expect(root.querySelector(`label[for="${CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH}"]`)).toBeNull();
      } finally {
        fixture.destroy();
      }
    }
  });

  it('lets comment translation advance with unused overlength Other descriptions', async () => {
    await configureTranslationForm();
    const { fixture, formGroup } = renderTranslationForm(savedFlag('FL1'));
    const component = fixture.componentInstance;
    const other = formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)!;
    const otherWelsh = formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH)!;
    const childNext = vi.fn();
    component.childJourney = { next: childNext } as never;
    component.journeyEndPageNumber = 1;
    const sourceDescription = 'x'.repeat(201);
    const welshDescription = 'y'.repeat(201);

    try {
      other.setValue(sourceDescription);
      otherWelsh.setValue(welshDescription);
      const root = fixture.nativeElement as HTMLElement;
      const welshComment = root.querySelector<HTMLTextAreaElement>(`#${CaseFlagFormFields.COMMENTS_WELSH}`)!;
      welshComment.value = 'Sylw newydd';
      welshComment.dispatchEvent(new Event('input', { bubbles: true }));

      component.next();

      expect(component.errorMessages).toEqual([]);
      expect(childNext).toHaveBeenCalledOnce();
      expect(formGroup.get(CaseFlagFormFields.COMMENTS_WELSH)?.value).toBe('Sylw newydd');
      expect(other.value).toBe(sourceDescription);
      expect(otherWelsh.value).toBe(welshDescription);
    } finally {
      fixture.destroy();
    }
  });
});
