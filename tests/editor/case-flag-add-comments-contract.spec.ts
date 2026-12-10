import { CommonModule } from '@angular/common';
import { Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { AddCommentsComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/add-comments/add-comments.component';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';
import {
  AddCommentsErrorMessage, CaseFlagFieldState, CaseFlagFormFields
} from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

function addComments(options: { optional?: boolean; external?: boolean; flagType?: unknown } = {}) {
  const component = Object.create(AddCommentsComponent.prototype) as AddCommentsComponent;
  const emitted = vi.fn();
  Object.assign(component, {
    formGroup: new FormGroup({
      [CaseFlagFormFields.FLAG_TYPE]: new FormControl(options.flagType ?? null),
      [CaseFlagFormFields.IS_VISIBLE_INTERNALLY_ONLY]: new FormControl(false),
      flagComments: new FormControl('')
    }),
    optional: options.optional ?? false,
    isDisplayContextParameterExternal: options.external ?? false,
    flagCommentsControlName: 'flagComments',
    commentsMaxCharLimit: 200,
    caseFlagStateEmitter: { emit: emitted }
  });
  return { component, emitted };
}

async function configureAddCommentsTestBed() {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [AddCommentsComponent, TranslateStub],
    providers: [{
      provide: MultipageComponentStateService,
      useValue: { addTojourneyCollection: vi.fn(), getJourneyState: vi.fn(() => null), setJourneyState: vi.fn() }
    }]
  }).compileComponents();
}

function renderAddComments(optional = false) {
  const fixture = TestBed.createComponent(AddCommentsComponent);
  fixture.componentInstance.formGroup = new FormGroup({});
  fixture.componentInstance.optional = optional;
  fixture.detectChanges();
  return fixture;
}

describe('Case flag comments entry contracts', () => {
  it('asks for a comment on a required internal flag and reports the field for correction', () => {
    const { component, emitted } = addComments();

    component.onNext();

    expect(component.flagCommentsNotEnteredErrorMessage).toBe(AddCommentsErrorMessage.FLAG_COMMENTS_NOT_ENTERED);
    expect(emitted).toHaveBeenCalledWith({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_COMMENTS,
      errorMessages: [{ title: '', description: AddCommentsErrorMessage.FLAG_COMMENTS_NOT_ENTERED, fieldId: 'flagComments' }]
    });
  });

  it('uses support-request wording when an external user leaves the required comment blank', () => {
    const { component, emitted } = addComments({ external: true });

    component.onNext();

    expect(component.flagCommentsNotEnteredErrorMessage).toBe(AddCommentsErrorMessage.FLAG_COMMENTS_NOT_ENTERED_EXTERNAL);
    expect(emitted.mock.calls[0][0].errorMessages[0].description)
      .toBe(AddCommentsErrorMessage.FLAG_COMMENTS_NOT_ENTERED_EXTERNAL);
  });

  it('accepts an empty comment when the selected flag type makes comments optional', () => {
    const { component, emitted } = addComments({ optional: true });

    component.onNext();

    expect(component.errorMessages).toEqual([]);
    expect(component.flagCommentsNotEnteredErrorMessage).toBeNull();
    expect(emitted).toHaveBeenCalledWith({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_COMMENTS, errorMessages: [] });
  });

  it('marks comments optional when reference data says the selected leaf does not require them', () => {
    const { component } = addComments({ flagType: { flagCode: 'NO_COMMENT', isParent: false, flagComment: false } });

    component.ngOnInit();
    component.onNext();

    expect(component.optional).toBe(true);
    expect(component.errorMessages).toEqual([]);
  });

  it('rejects comments over the 200-character limit while allowing the user to correct the field', () => {
    const { component } = addComments();
    component.formGroup.get('flagComments')?.setValue('x'.repeat(201));

    component.onNext();

    expect(component.flagCommentsCharLimitErrorMessage).toBe(AddCommentsErrorMessage.FLAG_COMMENTS_CHAR_LIMIT_EXCEEDED);
    expect(component.errorMessages).toEqual([{
      title: '', description: AddCommentsErrorMessage.FLAG_COMMENTS_CHAR_LIMIT_EXCEEDED, fieldId: 'flagComments'
    }]);
  });

  it('renders the optional marker only for optional comments', async () => {
    await configureAddCommentsTestBed();
    for (const [optional, expected] of [[true, true], [false, false]]) {
      const fixture = renderAddComments(optional);
      const label = fixture.nativeElement.querySelector('label[for="flagComments"]') as HTMLLabelElement;
      expect(label.textContent?.includes('(optional)')).toBe(expected);
      fixture.destroy();
    }
  });

  it('accepts the exact 200-character boundary for required and optional comments', async () => {
    await configureAddCommentsTestBed();
    for (const optional of [false, true]) {
      const fixture = renderAddComments(optional);
      const textarea = fixture.nativeElement.querySelector('textarea#flagComments') as HTMLTextAreaElement;
      textarea.value = 'x'.repeat(200);
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();

      expect(fixture.componentInstance.formGroup.get('flagComments')?.value).toHaveLength(200);
      fixture.componentInstance.onNext();
      fixture.detectChanges();

      expect(fixture.componentInstance.errorMessages).toEqual([]);
      expect(fixture.nativeElement.querySelector('#add-comments-char-limit-error')).toBeNull();
      fixture.destroy();
    }
  });
});
