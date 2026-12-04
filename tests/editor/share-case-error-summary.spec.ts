import { SimpleChange } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { HmctsErrorSummaryComponent, HmctsErrorMessage } from '../../projects/core-lib/case/share-case/hmcts-error-summary.component';

export const registered = true;

describe('Share case error summary focus', () => {
  it('waits until the new summary exists before focusing it', () => {
    const focus = vi.fn();
    const summaryElement = { focus } as unknown as HTMLElement;
    const getElementById = vi.fn().mockReturnValueOnce(null).mockReturnValueOnce(summaryElement);
    const component = new HmctsErrorSummaryComponent({
      title: 'Share a case', getElementById
    } as unknown as Document);
    const previousMessages: HmctsErrorMessage[] = [];
    const nextMessages: HmctsErrorMessage[] = [{ id: 'email', message: 'Enter an email address' }];
    component.errorMessages = nextMessages;
    component.ngOnChanges({
      errorMessages: new SimpleChange(previousMessages, nextMessages, false)
    });

    expect(getElementById).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
    component.ngAfterViewChecked();
    expect(getElementById).toHaveBeenCalledWith('errorSummary');
    expect(focus).not.toHaveBeenCalled();
    component.ngAfterViewChecked();
    expect(focus).toHaveBeenCalledOnce();
  });
});
