import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject, of, ReplaySubject, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';
import type { QmCaseQueriesCollection } from '@hmcts/rpx-xui-core-lib/case/query-read';
import { QualifyingQuestionService } from '@hmcts/rpx-xui-core-lib/case/query-qualification';
import { CloseQueryComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/close-query/close-query.component';
import { AlertService, ErrorNotifierService } from '../../projects/core-lib/case/editor-source/lib/shared/services';
import { CaseNotifier, CasesService, WorkAllocationService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services';
import { QueryManagementService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/services/query-management.service';
import { QueryCreateContext } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/models';
import { QueryCheckYourAnswersComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/query-check-your-answers/query-check-your-answers.component';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: string, _unused: null, fallback?: string): string {
    return fallback ?? value;
  }
}

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (submitted) {
      <h1>Response submitted</h1>
    } @else if (reviewing) {
      <ccd-query-check-your-answers
        [queryCreateContext]="respondContext"
        [queryItem]="queryItem"
        [formGroup]="form"
        [eventData]="eventData"
        [qmCaseQueriesCollectionData]="queries"
        (callbackConfirmationMessage)="confirmation = $event"
        (createEventResponse)="response = $event"
        (querySubmitted)="submitted = $event"
        (backClicked)="reviewing = false" />
    } @else {
      <ccd-close-query [formGroup]="form" />
      <button type="button" (click)="reviewing = true">Review response</button>
    }
  `
})
class CloseQueryReviewHost {
  readonly form = queryForm({
    body: 'The response details',
    attachments: [{ id: 'document-1', document_url: '/documents/1' }]
  });
  readonly respondContext = QueryCreateContext.RESPOND;
  readonly queryItem = { subject: 'Submitted query' } as never;
  readonly eventData = {} as never;
  readonly queries: QmCaseQueriesCollection = { caseQueries: { partyName: 'Synthetic party', roleOnCase: '', caseMessages: [] } };
  confirmation: unknown;
  response: unknown;
  submitted = false;
  reviewing = true;
}

let fixture: ComponentFixture<QueryCheckYourAnswersComponent> | undefined;

async function configureReviewTestBed(tasks$ = of({ tasks: [{ id: 'task-1' }] }), submission?: {
  createEvent: () => unknown;
  completeTask: () => unknown;
}) {
  TestBed.resetTestingModule();
  const caseDetails = {
    case_id: 'case-1',
    case_type: { id: 'Family', jurisdiction: { id: 'FAMILY' } },
    triggers: [{ id: 'queryManagementRaiseQuery', name: 'Raise a query', description: 'Raise query' },
      { id: 'queryManagementRespondQuery', name: 'Respond to query', description: 'Respond query' }]
  };
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [CloseQueryReviewHost, CloseQueryComponent, QueryCheckYourAnswersComponent, TranslateStub],
    schemas: [CUSTOM_ELEMENTS_SCHEMA],
    providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { params: {}, queryParams: { tid: 'task-1' } } } },
      { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
      { provide: CasesService, useValue: { createEvent: submission?.createEvent } },
      { provide: CaseNotifier, useValue: { caseView: new BehaviorSubject(caseDetails) } },
      { provide: WorkAllocationService, useValue: { getTasksByCaseIdAndEventId: () => tasks$, completeTask: submission?.completeTask } },
      { provide: QualifyingQuestionService, useValue: { clearQualifyingQuestionSelection: vi.fn() } },
      { provide: QueryManagementService, useValue: { setCaseQueriesCollectionData: (): void => undefined } },
      { provide: ErrorNotifierService, useValue: {} },
      { provide: AlertService, useValue: {} }
    ]
  }).compileComponents();
}

async function mount(context: QueryCreateContext, formGroup: FormGroup, subject = 'Submitted query') {
  await configureReviewTestBed();
  fixture = TestBed.createComponent(QueryCheckYourAnswersComponent);
  const component = fixture.componentInstance;
  component.readyToSubmit = true;
  component.queryCreateContext = context;
  component.queryItem = { subject } as never;
  component.formGroup = formGroup;
  component.errorMessages = [];
  component.filteredTasks = [];
  component.eventData = {} as never;
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

function queryForm(overrides: { name?: string; body?: string; attachments?: unknown[] } = {}): FormGroup {
  return new FormGroup({
    subject: new FormControl('New query subject'),
    name: new FormControl(overrides.name ?? 'Applicant Ada', Validators.required),
    body: new FormControl(overrides.body ?? 'Query details', Validators.required),
    isHearingRelated: new FormControl(false),
    hearingDate: new FormControl(null),
    attachments: new FormControl(overrides.attachments ?? []),
    closeQuery: new FormControl(false)
  });
}

afterEach(() => {
  fixture?.destroy();
  fixture = undefined;
  TestBed.resetTestingModule();
});

describe('QueryCheckYourAnswers rendered migration contracts', () => {
  it('renders the RESPOND heading and submitted-query, response, attachment and close rows', async () => {
    const tasks$ = new ReplaySubject<{ tasks: { id: string }[] }>(1);
    const initialSave = new Subject<object>();
    const saved = new Subject<object>();
    const first = new Subject<void>();
    const retry = new Subject<void>();
    const last = new Subject<void>();
    const createEvent = vi.fn(() => saved).mockReturnValueOnce(initialSave);
    const completeTask = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(retry).mockReturnValueOnce(last);
    await configureReviewTestBed(tasks$, { createEvent, completeTask });
    const current = TestBed.createComponent(CloseQueryReviewHost);
    const logger = vi.spyOn(StructuredLoggerService.prototype, 'error').mockImplementation(() => {});
    const root = current.nativeElement as HTMLElement;
    const closingValue = () => Array.from(root.querySelectorAll('.govuk-summary-list__row'))
      .find(row => row.querySelector('.govuk-summary-list__key')?.textContent?.trim() === 'Closing the query')
      ?.querySelector('.govuk-summary-list__value')?.textContent?.trim();

    try {
      current.detectChanges();
      await current.whenStable();
      const review = current.debugElement.query(By.directive(QueryCheckYourAnswersComponent))
        .componentInstance as QueryCheckYourAnswersComponent;
      expect(tasks$.observed).toBe(true);
      expect(root.querySelector('h1')).toBeNull();
      expect(root.querySelector('button[type="submit"]')).toBeNull();

      tasks$.next({ tasks: [{ id: 'other-task' }, { id: 'task-1' }] });
      tasks$.complete();
      await current.whenStable();
      expect(review.filteredTasks).toEqual([{ id: 'task-1' }]);
      expect(root.querySelector('button[type="submit"]')?.textContent?.trim()).toBe('Submit');
      expect(root.querySelector('h1')?.textContent?.trim()).toBe('Review query response details');
      expect(root.querySelector('.govuk-caption-l')).toBeNull();
      expect(Array.from(root.querySelectorAll('.govuk-summary-list__key'), row => row.textContent?.trim()))
        .toEqual(['Submitted query', 'Response detail', 'Document attached', 'Closing the query']);
      expect(Array.from(root.querySelectorAll('.govuk-summary-list__value'), row => row.textContent?.trim()))
        .toContain('The response details');
      expect(closingValue()).toBe('No answer');

      await page.getByRole('button', { name: 'Previous', exact: true }).click();
      current.detectChanges();
      expect(root.querySelector('ccd-query-check-your-answers')).toBeNull();
      const checkbox = page.getByRole('checkbox', { name: 'I want to close this query', exact: true });
      await expect.element(checkbox).not.toBeChecked();
      await checkbox.click();
      await expect.element(checkbox).toBeChecked();
      expect(current.componentInstance.form.get('closeQuery')?.value).toBe(true);

      await page.getByRole('button', { name: 'Review response', exact: true }).click();
      current.detectChanges();
      await current.whenStable();
      current.detectChanges();
      expect(root.querySelector('ccd-close-query')).toBeNull();
      expect(closingValue()).toBe('I want to close this query');

      const submit = page.getByRole('button', { name: 'Submit', exact: true });
      const previous = page.getByRole('button', { name: 'Previous', exact: true });
      await submit.click();
      await current.whenStable();
      await expect.element(previous).toBeDisabled();
      expect(initialSave.observed).toBe(true);
      const failure = { status: 500, message: 'Response could not be saved' };
      initialSave.error(failure);
      await current.whenStable();
      expect(logger).toHaveBeenCalledExactlyOnceWith('Error in query management API calls.', { error: failure });
      expect(completeTask).not.toHaveBeenCalled();
      expect(current.componentInstance.submitted).toBe(false);
      expect(current.componentInstance.response).toBeUndefined();
      const summary = () => root.querySelector('[aria-labelledby="event_error-summary-heading"]');
      expect(summary()?.textContent).toContain(failure.message);
      await expect.element(previous).toBeEnabled();

      await submit.click();
      await current.whenStable();
      expect(summary()).toBeNull();
      expect(createEvent).toHaveBeenCalledTimes(2);
      saved.next({ data: current.componentInstance.queries, after_submit_callback_response: { confirmation_body: 'Saved' } });
      saved.complete();
      // Drain the parent output listeners before the separate task request fails.
      await current.whenStable();
      expect(current.componentInstance.confirmation).toMatchObject({ body: 'Saved' });
      expect(current.componentInstance.response).toBe(current.componentInstance.queries['caseQueries']);
      expect(completeTask).toHaveBeenCalledExactlyOnceWith('task-1', 'Respond to query');
      const alert = () => root.querySelector('[role="alert"][aria-labelledby="task-completion-error-heading"]');
      const retryButton = page.getByRole('button', { name: 'Retry task completion', exact: true });
      for (const [attempt, message] of [[first, 'Task unavailable'], [retry, 'Still unavailable']] as const) {
        expect(attempt.observed).toBe(true);
        attempt.error({ status: 503, message });
        await current.whenStable();
        expect(current.componentInstance.submitted).toBe(false);
        expect(alert()?.textContent).toContain(message);
        await retryButton.click();
        await current.whenStable();
        expect(alert()).toBeNull();
      }
      last.next();
      last.complete();
      await current.whenStable();
      expect(root.querySelector('h1')?.textContent?.trim()).toBe('Response submitted');
      expect(createEvent).toHaveBeenCalledTimes(2);
      expect(completeTask).toHaveBeenCalledTimes(3);
      expect(logger).toHaveBeenCalledTimes(3);
    } finally {
      logger.mockRestore();
      current.destroy();
    }
  });

  it('renders the FOLLOWUP heading and query-detail and attachment rows', async () => {
    const current = await mount(QueryCreateContext.FOLLOWUP, queryForm({
      body: 'The follow-up details',
      attachments: [{ id: 'document-2', document_url: '/documents/2' }]
    }));
    const root = current.nativeElement as HTMLElement;

    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Review query details');
    expect(root.querySelector('.govuk-caption-l')).toBeNull();
    expect(Array.from(root.querySelectorAll('.govuk-summary-list__key'), row => row.textContent?.trim()))
      .toEqual(['Query detail', 'Document attached']);
    expect(Array.from(root.querySelectorAll('.govuk-summary-list__value'), row => row.textContent?.trim()))
      .toContain('The follow-up details');
    expect(root.textContent).not.toContain('Submitted query');
  });

  it('renders the NEW_QUERY caption, heading and five summary columns', async () => {
    const form = queryForm({
      attachments: [{
        originalDocumentName: 'notice.pdf',
        _links: { self: { href: '/documents/1' }, binary: { href: '/documents/1/binary' } }
      }]
    });
    form.get('isHearingRelated')?.setValue(true);
    const current = await mount(QueryCreateContext.NEW_QUERY, form);
    const root = current.nativeElement as HTMLElement;

    expect(root.querySelector('.govuk-caption-l')?.textContent?.trim()).toBe('Raise a query');
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Review query details');
    expect(Array.from(root.querySelectorAll('.govuk-summary-list__key'), row => row.textContent?.trim()))
      .toEqual([
        'Query subject',
        'Query detail',
        'Is the query hearing related?',
        'What is the date of the hearing?',
        'Upload a file to the query'
      ]);
  });

  it('keeps an empty query form invalid and accepts the required name and body when filled', async () => {
    const form = queryForm({ name: '', body: '' });
    const current = await mount(QueryCreateContext.RESPOND, form);

    expect(current.componentInstance.formGroup.valid).toBe(false);
    form.get('name')?.setValue('Applicant Ada');
    form.get('body')?.setValue('A complete query');
    expect(current.componentInstance.formGroup.valid).toBe(true);
  });
});
