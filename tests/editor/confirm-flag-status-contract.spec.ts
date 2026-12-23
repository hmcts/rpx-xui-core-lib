import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmFlagStatusComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/confirm-flag-status/confirm-flag-status.component';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services';
import { CaseFlagFieldState, ConfirmStatusErrorMessage } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

async function configureTestBed() {
  const mainJourney = { journeyPageNumber: -1 };
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [ConfirmFlagStatusComponent, TranslateStub],
    providers: [{
      provide: MultipageComponentStateService,
      useValue: {
        addTojourneyCollection: vi.fn(),
        getJourneyCollectionMainObject: () => mainJourney,
        setJourneyState: vi.fn()
      }
    }],
    schemas: [NO_ERRORS_SCHEMA]
  }).compileComponents();
}

function render(defaultStatus = 'Active'): ComponentFixture<ConfirmFlagStatusComponent> {
  const fixture = TestBed.createComponent(ConfirmFlagStatusComponent);
  fixture.componentRef.setInput('formGroup', new FormGroup({}));
  fixture.componentRef.setInput('defaultStatus', defaultStatus);
  fixture.detectChanges();
  return fixture;
}

function updateAfterValidation(fixture: ComponentFixture<ConfirmFlagStatusComponent>): void {
  fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
  fixture.detectChanges();
}

describe('Case flag status confirmation contracts', () => {
  it('preselects the Requested or Active workflow status', async () => {
    await configureTestBed();
    const requestedFixture = render('Requested');
    const requestedRadios = requestedFixture.nativeElement.querySelectorAll('.govuk-radios__input') as NodeListOf<HTMLInputElement>;
    expect(requestedRadios[0].checked).toBe(true);
    expect(requestedRadios[1].checked).toBe(false);
    expect(requestedRadios[2].checked).toBe(false);
    requestedFixture.destroy();

    const activeFixture = render('Active');
    const activeRadios = activeFixture.nativeElement.querySelectorAll('.govuk-radios__input') as NodeListOf<HTMLInputElement>;
    expect(activeRadios[0].checked).toBe(false);
    expect(activeRadios[1].checked).toBe(true);
    expect(activeRadios[2].checked).toBe(false);
    activeFixture.destroy();
  });

  it('advances the child journey only when status validation succeeds', async () => {
    await configureTestBed();
    const validFixture = render('Active');
    const validNext = vi.fn();
    Object.assign(validFixture.componentInstance, {
      journeyPageNumber: 0, journeyEndPageNumber: 1, childJourney: { next: validNext }
    });
    const validEmit = vi.spyOn(validFixture.componentInstance.caseFlagStateEmitter, 'emit');

    validFixture.componentInstance.next();

    expect(validEmit).toHaveBeenCalledWith({ currentCaseFlagFieldState: CaseFlagFieldState.FLAG_STATUS, errorMessages: [] });
    expect(validNext).toHaveBeenCalledOnce();
    validFixture.destroy();

    const invalidFixture = render('Not approved');
    const invalidNext = vi.fn();
    Object.assign(invalidFixture.componentInstance, {
      journeyPageNumber: 0, journeyEndPageNumber: 1, childJourney: { next: invalidNext }
    });
    const invalidEmit = vi.spyOn(invalidFixture.componentInstance.caseFlagStateEmitter, 'emit');

    invalidFixture.componentInstance.next();

    expect(invalidEmit).toHaveBeenCalledWith({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_STATUS,
      errorMessages: [{
        title: '', description: ConfirmStatusErrorMessage.STATUS_REASON_NOT_ENTERED, fieldId: 'statusReason'
      }]
    });
    expect(invalidNext).not.toHaveBeenCalled();
    invalidFixture.destroy();
  });

  it('requires a reason for Not approved', async () => {
    await configureTestBed();
    const fixture = render();
    const emitted = vi.spyOn(fixture.componentInstance.caseFlagStateEmitter, 'emit');
    const radios = fixture.nativeElement.querySelectorAll('.govuk-radios__input') as NodeListOf<HTMLInputElement>;
    radios[2].click();
    fixture.detectChanges();

    fixture.componentInstance.onNext();
    updateAfterValidation(fixture);

    expect(fixture.componentInstance.errorMessages[0]).toEqual({
      title: '',
      description: ConfirmStatusErrorMessage.STATUS_REASON_NOT_ENTERED,
      fieldId: fixture.componentInstance.statusReasonControlName
    });
    expect(emitted).toHaveBeenCalledWith({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_STATUS,
      errorMessages: fixture.componentInstance.errorMessages
    });
    const error = fixture.nativeElement.querySelector('#status-reason-not-entered-error-message') as HTMLElement;
    expect(error.textContent).toContain(ConfirmStatusErrorMessage.STATUS_REASON_NOT_ENTERED);
    fixture.destroy();
  });

  it('allows an empty reason for a status that does not require one', async () => {
    await configureTestBed();
    const fixture = render();
    const radios = fixture.nativeElement.querySelectorAll('.govuk-radios__input') as NodeListOf<HTMLInputElement>;

    for (const radio of [radios[0], radios[1]]) {
      radio.click();
      fixture.detectChanges();
      fixture.componentInstance.onNext();
      updateAfterValidation(fixture);

      expect(fixture.componentInstance.errorMessages).toEqual([]);
      expect(fixture.nativeElement.querySelector('.govuk-error-message')).toBeNull();
    }
    fixture.destroy();
  });

  it('accepts a reason at exactly 200 characters', async () => {
    await configureTestBed();
    const fixture = render();
    const radios = fixture.nativeElement.querySelectorAll('.govuk-radios__input') as NodeListOf<HTMLInputElement>;
    const textarea = fixture.nativeElement.querySelector('.govuk-textarea') as HTMLTextAreaElement;

    for (const radio of [radios[0], radios[2]]) {
      radio.click();
      fixture.detectChanges();
      textarea.value = 'x'.repeat(200);
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.componentInstance.onNext();
      updateAfterValidation(fixture);

      expect(fixture.componentInstance.errorMessages).toEqual([]);
      expect(fixture.nativeElement.querySelector('.govuk-error-message')).toBeNull();
    }
    fixture.destroy();
  });

  it('rejects a reason over 200 characters for optional and mandatory statuses', async () => {
    await configureTestBed();
    const fixture = render();
    const radios = fixture.nativeElement.querySelectorAll('.govuk-radios__input') as NodeListOf<HTMLInputElement>;
    const textarea = fixture.nativeElement.querySelector('.govuk-textarea') as HTMLTextAreaElement;

    for (const radio of [radios[0], radios[2]]) {
      radio.click();
      fixture.detectChanges();
      textarea.value = 'x'.repeat(201);
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.componentInstance.onNext();
      updateAfterValidation(fixture);

      expect(fixture.componentInstance.errorMessages[0]).toEqual({
        title: '',
        description: ConfirmStatusErrorMessage.STATUS_REASON_CHAR_LIMIT_EXCEEDED,
        fieldId: fixture.componentInstance.statusReasonControlName
      });
      const error = fixture.nativeElement.querySelector('#status-reason-char-limit-error') as HTMLElement;
      expect(error.textContent).toContain(ConfirmStatusErrorMessage.STATUS_REASON_CHAR_LIMIT_EXCEEDED);
    }
    fixture.destroy();
  });
});
