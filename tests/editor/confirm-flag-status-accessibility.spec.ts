import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services';
import { ConfirmFlagStatusComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/confirm-flag-status/confirm-flag-status.component';
import { ConfirmStatusErrorMessage } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

describe('Confirm flag status accessibility', () => {
  it('labels the reason textarea and associates its hint and validation messages', async () => {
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

    const fixture = TestBed.createComponent(ConfirmFlagStatusComponent);
    fixture.componentRef.setInput('formGroup', new FormGroup({}));
    fixture.componentRef.setInput('defaultStatus', 'Active');
    fixture.detectChanges();
    const label = fixture.nativeElement.querySelector('label[for="statusReason"]') as HTMLLabelElement;
    expect(label).not.toBeNull();
    expect(label.textContent).toContain('Reason for status change');

    fixture.componentInstance.statusReasonNotEnteredErrorMessage = ConfirmStatusErrorMessage.STATUS_REASON_NOT_ENTERED;
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    const textarea = fixture.nativeElement.querySelector('#statusReason') as HTMLTextAreaElement;
    const describedBy = textarea.getAttribute('aria-describedby')?.split(/\s+/) ?? [];
    expect(describedBy).toEqual(expect.arrayContaining([
      'status-reason-hint',
      'status-reason-not-entered-error-message',
      'status-reason-char-limit-info'
    ]));
    expect(fixture.nativeElement.querySelector('#status-reason-not-entered-error-message')).not.toBeNull();
    fixture.destroy();
  });
});
