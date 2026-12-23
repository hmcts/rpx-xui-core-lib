import { describe, expect, it, vi } from 'vitest';
import type {} from '@vitest/browser/matchers';
import { CommonModule, Location } from '@angular/common';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { RpxTranslatePipe } from '@hmcts/rpx-xui-core-lib/i18n';
import { CaseEditGenericErrorsComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-generic-errors/case-edit-generic-errors.component';
import { CaseFullAccessViewComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-full-access-view/case-full-access-view.component';
import { ActivityPollingService, AlertService, DraftService, ErrorNotifierService, LoadingService, NavigationNotifierService, OrderService, SessionStorageService } from '../../projects/core-lib/case/editor-source/lib/shared/services';
import { ConvertHrefToRouterService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/convert-href-to-router.service';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services';
import { CaseFlagStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-flag-state.service';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false }) class TranslateStub implements PipeTransform { transform(value: unknown): unknown { return value; } }
@Pipe({ name: 'ccdTabFields', standalone: false }) class TabStub implements PipeTransform { transform(value: unknown): unknown { return value; } }
@Pipe({ name: 'ccdReadFieldsFilter', standalone: false }) class FilterStub implements PipeTransform { transform(value: unknown, ...args: unknown[]): unknown { void args; return value; } }
@Pipe({ name: 'ccdIsCompound', standalone: false }) class CompoundStub implements PipeTransform { transform(value: unknown): unknown { return value; } }

function headingId(root: HTMLElement): string {
  const summary = root.querySelector<HTMLElement>('.error-summary');
  expect(summary).not.toBeNull();
  const id = summary.getAttribute('aria-labelledby');
  expect(root.querySelectorAll(`#${id}`).length).toBe(1);
  return id;
}

describe('Editor error summary accessibility', () => {
  it('renders generic and detailed event errors while suppressing the generic fallback for callback errors or warnings', async () => {
    await TestBed.configureTestingModule({ imports: [CommonModule], declarations: [CaseEditGenericErrorsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(CaseEditGenericErrorsComponent);
    fixture.componentInstance.error = {} as typeof fixture.componentInstance.error;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(headingId(fixture.nativeElement)).toBe('edit-case-event_error-summary-heading');
    expect(fixture.nativeElement.textContent).toContain('Something went wrong');
    expect(fixture.nativeElement.textContent).toContain("We're working to fix the problem. Try again shortly.");

    const eventError = 'The selected event is unavailable for this case type.';
    fixture.componentRef.setInput('error', { message: eventError });
    fixture.detectChanges();
    const summaries = fixture.nativeElement.querySelectorAll('.error-summary') as NodeListOf<HTMLElement>;
    expect(summaries[0]?.querySelector('p')?.textContent?.trim()).toBe(eventError);
    expect(summaries).toHaveLength(1);
    expect(summaries[0].querySelector('h3')?.textContent?.trim()).toBe('The event could not be created');
    expect(summaries[0].querySelector('.error-summary-list')).toBeNull();
    await expect.element(summaries[0]).toBeVisible();

    fixture.componentRef.setInput('error', {
      message: 'There are field validation errors',
      details: { field_errors: [{ message: 'First field error' }, { message: 'Second field error' }] }
    } as typeof fixture.componentInstance.error);
    fixture.detectChanges();
    expect(headingId(fixture.nativeElement)).toBe('edit-case-event_error-details-heading');
    expect(fixture.nativeElement.textContent).toContain('There are field validation errors');
    expect(Array.from(fixture.nativeElement.querySelectorAll('.error-summary-list li'), (item: HTMLElement) => item.textContent?.trim()))
      .toEqual(['First field error', 'Second field error']);

    for (const error of [
      { callbackErrors: ['First error', 'Second error'] },
      { callbackWarnings: ['First warning', 'Second warning'] }
    ]) {
      fixture.componentRef.setInput('error', error as typeof fixture.componentInstance.error);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.error-summary')).toBeNull();
    }
    fixture.destroy();
  });

  it('associates one heading for each generic or callback viewer error branch', async () => {
    vi.spyOn(CaseFullAccessViewComponent.prototype, 'ngOnInit').mockImplementation(() => undefined);
    vi.spyOn(CaseFullAccessViewComponent.prototype, 'ngOnDestroy').mockImplementation(() => undefined);
    await TestBed.configureTestingModule({ imports: [CommonModule], declarations: [CaseFullAccessViewComponent, TranslateStub, TabStub, FilterStub, CompoundStub],
      providers: [ActivatedRoute, Router, NavigationNotifierService, OrderService, ActivityPollingService, MatDialog, AlertService, DraftService,
        ErrorNotifierService, ConvertHrefToRouterService, Location, SessionStorageService, RpxTranslatePipe, LoadingService, LinkedCasesService, CaseFlagStateService]
        .map(provide => ({ provide, useValue: {} })), schemas: [NO_ERRORS_SCHEMA] }).compileComponents();
    const fixture = TestBed.createComponent(CaseFullAccessViewComponent);
    fixture.componentInstance.hasPrint = false;
    fixture.componentInstance.hasEventSelector = false;
    fixture.componentInstance.caseDetails = { case_id: '123', case_type: {} } as typeof fixture.componentInstance.caseDetails;
    vi.spyOn(fixture.componentInstance, 'hasTabsPresent').mockReturnValue(false);
    fixture.componentInstance.error = {};
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(headingId(fixture.nativeElement)).toBe('edit-case-event_error-summary-heading');
    fixture.destroy();

    const detailed = TestBed.createComponent(CaseFullAccessViewComponent);
    detailed.componentInstance.hasPrint = false;
    detailed.componentInstance.hasEventSelector = false;
    detailed.componentInstance.caseDetails = { case_id: '123', case_type: {} } as typeof detailed.componentInstance.caseDetails;
    vi.spyOn(detailed.componentInstance, 'hasTabsPresent').mockReturnValue(false);
    detailed.componentInstance.error = { details: {} };
    detailed.detectChanges();
    expect(headingId(detailed.nativeElement)).toBe('edit-case-event_error-details-heading');
    detailed.destroy();
  });
});
