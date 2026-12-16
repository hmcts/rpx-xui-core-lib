import { CommonModule } from '@angular/common';
import { Component, CUSTOM_ELEMENTS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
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
  template: `
    @if (reviewing) {
      <ccd-query-check-your-answers
        [queryCreateContext]="respondContext"
        [queryItem]="queryItem"
        [formGroup]="form"
        [eventData]="eventData"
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
  reviewing = true;
}

let fixture: ComponentFixture<QueryCheckYourAnswersComponent> | undefined;

async function configureReviewTestBed() {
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
      { provide: CasesService, useValue: {} },
      { provide: CaseNotifier, useValue: { caseView: new BehaviorSubject(caseDetails) } },
      { provide: WorkAllocationService, useValue: { getTasksByCaseIdAndEventId: () => of({ tasks: [{ id: 'task-1' }] }) } },
      { provide: QualifyingQuestionService, useValue: {} },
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
    await configureReviewTestBed();
    const current = TestBed.createComponent(CloseQueryReviewHost);
    const root = current.nativeElement as HTMLElement;
    const closingValue = () => Array.from(root.querySelectorAll('.govuk-summary-list__row'))
      .find(row => row.querySelector('.govuk-summary-list__key')?.textContent?.trim() === 'Closing the query')
      ?.querySelector('.govuk-summary-list__value')?.textContent?.trim();

    try {
      current.detectChanges();
      await current.whenStable();
      current.detectChanges();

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
    } finally {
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
