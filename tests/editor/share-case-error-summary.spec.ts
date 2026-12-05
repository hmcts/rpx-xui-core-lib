import { CommonModule } from '@angular/common';
import { Pipe, PipeTransform, SimpleChange } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { HmctsErrorSummaryComponent, HmctsErrorMessage } from '../../projects/core-lib/case/share-case/hmcts-error-summary.component';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslationPipe implements PipeTransform {
  transform(value: string): string { return value; }
}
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

describe('case sharing rendered components', () => {
  let originalTitle: string;

  beforeEach(async () => {
    originalTitle = document.title;
    await TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [HmctsErrorSummaryComponent, TranslationPipe]
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.title = originalTitle;
  });

  it('renders linked and unlinked error messages, then switches to a warning without a stale title', async () => {
    const target = document.createElement('input');
    target.id = 'summary-target';
    document.body.appendChild(target);
    const summaryFixture = TestBed.createComponent(HmctsErrorSummaryComponent);
    summaryFixture.componentRef.setInput('idPrefix', 'share-');
    summaryFixture.componentRef.setInput('header', 'There is a problem');
    summaryFixture.componentRef.setInput('errorMessages', [
      { id: 'summary-target', message: 'Correct the case title' },
      { id: 'missing-target', message: 'Check the case reference' }
    ]);
    summaryFixture.detectChanges();
    await summaryFixture.whenStable();
    summaryFixture.detectChanges();

    expect(summaryFixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('There is a problem');
    expect(summaryFixture.nativeElement.querySelector('a[href="#summary-target"]')?.textContent)
      .toContain('Correct the case title');
    expect(summaryFixture.nativeElement.querySelector('span')?.textContent).toContain('Check the case reference');
    expect(document.title).toBe(`Error: ${originalTitle}`);
    await userEvent.click(summaryFixture.nativeElement.querySelector('a[href="#summary-target"]') as HTMLAnchorElement);
    expect(document.activeElement).toBe(target);

    summaryFixture.componentRef.setInput('showWarningMessage', true);
    summaryFixture.componentRef.setInput('errorMessages', [{ id: 'summary-target', message: 'This action is not available' }]);
    summaryFixture.detectChanges();
    await summaryFixture.whenStable();
    summaryFixture.detectChanges();
    expect(summaryFixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(summaryFixture.nativeElement.querySelector('.hmcts-banner--warning')?.textContent)
      .toContain('This action is not available');
    expect(document.title).toBe(originalTitle);

    summaryFixture.componentRef.setInput('showWarningMessage', false);
    summaryFixture.componentRef.setInput('errorMessages', []);
    summaryFixture.detectChanges();
    await summaryFixture.whenStable();
    summaryFixture.detectChanges();
    expect(summaryFixture.nativeElement.querySelector('.hmcts-banner--warning')).toBeNull();
    expect(summaryFixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    summaryFixture.destroy();
    target.remove();
  });
});
