import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectorRef, Component, EnvironmentInjector, NgModule, ViewChild, createNgModule } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';
import { AbstractAppConfig, CaseEventTrigger, CaseField, CaseNotifier, CaseView, CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  QualifyingQuestionDetailComponent,
  QualifyingQuestionOptionsComponent,
  QualifyingQuestionService,
  QualifyingQuestionsErrorMessage,
  QueryQualificationModule
} from '@hmcts/rpx-xui-core-lib/case/query-qualification';
import type { CaseTypeQualifyingQuestions, QualifyingQuestion } from '@hmcts/rpx-xui-core-lib/case/query-qualification';
import { QueryCreateContext } from '@hmcts/rpx-xui-core-lib/case/query-read';
import type { QmCaseQueriesCollection } from '@hmcts/rpx-xui-core-lib/case/query-read';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { EffectsModule } from '@ngrx/effects';
import { Store, StoreModule } from '@ngrx/store';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseEditorModule } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-editor.module';
import { WorkAllocationService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/work-allocation.service';
import { DialogsModule } from '../../projects/core-lib/case/editor-source/lib/shared/components/dialogs/dialogs.module';
import { PaletteModule } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/palette.module';
import { QueryCheckYourAnswersComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/query-check-your-answers/query-check-your-answers.component';
import { QualifyingQuestionService as LegacySelection } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/services/qualifying-question.service';
import { QueryManagementService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/services/query-management.service';
import { AlertService } from '../../projects/core-lib/case/editor-source/lib/shared/services/alert/alert.service';
import { ErrorNotifierService } from '../../projects/core-lib/case/editor-source/lib/shared/services/error/error-notifier.service';
import { connectFixtureViewer } from './search-viewer-session';

const questions: CaseTypeQualifyingQuestions = {
  Synthetic: [
    { name: 'Bilingual help', markdown: '## Guidance in English', markdown_cy: '## Canllawiau yn Gymraeg', url: '/help' },
    { name: 'English help', markdown: '## English fallback', url: '' }
  ]
};
const [bilingual, englishOnly] = questions.Synthetic;

@Component({
  standalone: false,
  template: `
    <ccd-qualifying-question-options [qualifyingQuestionsControl]="control" [qualifyingQuestions$]="options"
      (questionSelected)="selected.push($event)">
    </ccd-qualifying-question-options>
    <button type="button" data-testid="open-queries-tab" (click)="openQueriesTab()">Open Queries tab</button>
    @if (detail) {
      <ccd-qualifying-question-detail [qualifyingQuestion]="detail"></ccd-qualifying-question-detail>
    }
  `
})
class QualificationHost {
  @ViewChild(QualifyingQuestionOptionsComponent) private optionsComponent?: QualifyingQuestionOptionsComponent;
  readonly control = new FormControl<QualifyingQuestion>(null, Validators.required);
  readonly options = of(questions.Synthetic);
  readonly selected: QualifyingQuestion[] = [];
  detail?: QualifyingQuestion;

  openQueriesTab(): void {
    this.optionsComponent?.click();
  }
}

@NgModule({ imports: [QueryQualificationModule], declarations: [QualificationHost] })
class QualificationHostModule {}

@Component({
  standalone: false,
  template: `
    <ccd-qualifying-question-options [qualifyingQuestionsControl]="selection" [qualifyingQuestions$]="options">
    </ccd-qualifying-question-options>
    <ccd-query-check-your-answers [formGroup]="queryForm" [queryCreateContext]="context"
      [eventData]="eventTrigger" [qmCaseQueriesCollectionData]="data" (querySubmitted)="submitted.push($event)">
    </ccd-query-check-your-answers>
  `
})
class PaletteHost {
  readonly selection = new FormControl<QualifyingQuestion>(null, Validators.required);
  readonly options = of(questions.Synthetic);
  readonly queryForm = new FormGroup({
    subject: new FormControl('Synthetic subject'),
    body: new FormControl('Synthetic body'),
    isHearingRelated: new FormControl(false),
    attachments: new FormControl([])
  });
  readonly context = QueryCreateContext.NEW_QUERY;
  readonly data: QmCaseQueriesCollection = { caseQueries: { partyName: 'Synthetic party', roleOnCase: '', caseMessages: [] } };
  readonly eventTrigger = Object.assign(new CaseEventTrigger(), {
    event_token: 'synthetic-token',
    case_fields: [Object.assign(new CaseField(), {
      id: 'caseQueries',
      field_type: { id: 'CaseQueriesCollection', type: 'Complex' },
      display_context: 'OPTIONAL',
      value: this.data.caseQueries
    })]
  });
  readonly submitted: boolean[] = [];
}

@NgModule({ imports: [CaseEditorModule, DialogsModule, PaletteModule], declarations: [PaletteHost] })
class PaletteHostModule {}

const translationProviders = (language$: BehaviorSubject<'en' | 'cy'>) => [{
  provide: RpxTranslationService,
  useValue: {
    language$,
    getTranslation$: (value: string) => of(value),
    getTranslationWithYesOrNo$: (_phrase: string, value: string) => of(value)
  },
}];

async function renderChanges<T>(fixture: ComponentFixture<T>): Promise<void> {
  fixture.changeDetectorRef.markForCheck();
  fixture.debugElement.query(By.directive(QueryCheckYourAnswersComponent))?.injector.get(ChangeDetectorRef).markForCheck();
  fixture.detectChanges();
  await fixture.whenStable();
}

function root<T>(fixture: ComponentFixture<T>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

afterEach(() => {
  try { TestBed.resetTestingModule(); }
  finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

describe('Query qualification', () => {
  it('renders the host action and routes to the Queries tab with the current case identity', async () => {
    TestBed.configureTestingModule({
      imports: [QualificationHostModule],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { params: { cid: '12345', jurisdiction: 'TestJurisdiction', caseType: 'TestCaseType' } } }
        },
        ...translationProviders(new BehaviorSubject<'en' | 'cy'>('en'))
      ]
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(QualificationHost);
    await renderChanges(fixture);

    root(fixture).querySelector<HTMLButtonElement>('[data-testid="open-queries-tab"]')?.click();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(
      ['cases', 'case-details', 'TestJurisdiction', 'TestCaseType', '12345'],
      { fragment: 'Queries' }
    );
  });

  it('renders the required option error and emits the selected radio option', async () => {
    TestBed.configureTestingModule({
      imports: [QualificationHostModule],
      providers: [provideRouter([]), ...translationProviders(new BehaviorSubject<'en' | 'cy'>('en'))]
    });
    const fixture = TestBed.createComponent(QualificationHost);
    await renderChanges(fixture);

    expect(root(fixture).querySelector('.govuk-error-message')).toBeNull();
    expect(root(fixture).querySelector('.govuk-form-group')?.classList.contains('govuk-form-group--error')).toBe(false);
    fixture.componentInstance.control.markAsTouched();
    await renderChanges(fixture);
    const error = root(fixture).querySelector('.govuk-error-message');
    expect(error?.querySelector('.govuk-visually-hidden')?.textContent?.trim()).toBe('Error:');
    expect(error?.textContent?.trim()).toBe(`Error: ${QualifyingQuestionsErrorMessage.SELECT_AN_OPTION}`);
    expect(root(fixture).querySelector('.govuk-form-group')?.classList.contains('govuk-form-group--error')).toBe(true);

    const radio = root(fixture).querySelector<HTMLInputElement>('input[id="Bilingual help"]');
    expect(radio?.labels?.[0].textContent.trim()).toBe('Bilingual help');
    radio.click();
    await renderChanges(fixture);
    expect(fixture.componentInstance.control.value).toBe(bilingual);
    expect(fixture.componentInstance.selected).toEqual([bilingual]);
    expect(root(fixture).querySelector('.govuk-error-message')).toBeNull();
    expect(root(fixture).querySelector('.govuk-form-group')?.classList.contains('govuk-form-group--error')).toBe(false);

    const options = fixture.debugElement.query(By.directive(QualifyingQuestionOptionsComponent));
    const selection = options.injector.get(QualifyingQuestionService);
    selection.setQualifyingQuestionSelection(englishOnly);
    fixture.destroy();
    const restored = TestBed.createComponent(QualificationHost);
    await renderChanges(restored);
    expect(restored.componentInstance.control.value).toBe(englishOnly);
    expect(root(restored).querySelector<HTMLInputElement>('input[id="English help"]').checked).toBe(true);
  });

  it('renders Welsh detail and English fallback with the host Markdown renderer', async () => {
    const language$ = new BehaviorSubject<'en' | 'cy'>('en');
    TestBed.configureTestingModule({
      imports: [QualificationHostModule],
      providers: [provideRouter([]), provideCoreMarkdown(), ...translationProviders(language$)]
    });
    const fixture = TestBed.createComponent(QualificationHost);
    fixture.componentInstance.detail = bilingual;
    await renderChanges(fixture);
    const heading = () => root(fixture).querySelector('ccd-qualifying-question-detail ccd-markdown h2')?.textContent;
    await expect.poll(heading).toBe('Guidance in English');
    language$.next('cy');
    await renderChanges(fixture);
    await expect.poll(heading).toBe('Canllawiau yn Gymraeg');
    expect(language$.observed).toBe(true);

    fixture.destroy();
    expect(language$.observed).toBe(false);
    const initiallyWelsh = TestBed.createComponent(QualificationHost);
    initiallyWelsh.componentInstance.detail = bilingual;
    await renderChanges(initiallyWelsh);
    await expect.poll(() => root(initiallyWelsh).querySelector('ccd-markdown h2')?.textContent)
      .toBe('Canllawiau yn Gymraeg');
    initiallyWelsh.destroy();

    const fallback = TestBed.createComponent(QualificationHost);
    fallback.componentInstance.detail = englishOnly;
    await renderChanges(fallback);
    await expect.poll(() => root(fallback).querySelector('ccd-markdown h2')?.textContent).toBe('English fallback');
    fallback.destroy();

    const nullWelsh = TestBed.createComponent(QualificationHost);
    nullWelsh.componentInstance.detail = {
      ...englishOnly, markdown: '## English guidance with a null Welsh value', markdown_cy: null
    };
    await renderChanges(nullWelsh);
    await expect.poll(() => root(nullWelsh).querySelector('ccd-markdown h2')?.textContent)
      .toBe('English guidance with a null Welsh value');
    nullWelsh.destroy();

    const absent = TestBed.createComponent(QualifyingQuestionDetailComponent);
    await renderChanges(absent);
    expect(root(absent).querySelector('h1, ccd-markdown')).toBeNull();
  });

  it('keeps independent qualification module selections', () => {
    TestBed.configureTestingModule({});
    const rootInjector = TestBed.inject(EnvironmentInjector);
    const left = createNgModule(QueryQualificationModule, rootInjector);
    const right = createNgModule(QueryQualificationModule, rootInjector);
    try {
      const leftSelection = left.injector.get(QualifyingQuestionService);
      const rightSelection = right.injector.get(QualifyingQuestionService);
      expect(rootInjector.get(QualifyingQuestionService, null)).toBeNull();
      expect(leftSelection).not.toBe(rightSelection);
      leftSelection.setQualifyingQuestionSelection(bilingual);
      expect(rightSelection.getQualifyingQuestionSelection()).toBeNull();
      leftSelection.clearQualifyingQuestionSelection();
      expect(leftSelection.getQualifyingQuestionSelection()).toBeNull();
    } finally {
      left.destroy();
      right.destroy();
    }
  });

  it('shares Palette selection with Check Your Answers and clears only after successful submission', async () => {
    const first = new Subject<object>();
    const retry = new Subject<object>();
    const createEvent = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(retry);
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const errorLog = vi.spyOn(StructuredLoggerService.prototype, 'error').mockImplementation(() => {});
    TestBed.configureTestingModule({
      imports: [StoreModule.forRoot({}), EffectsModule.forRoot([]), PaletteHostModule],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        CaseNotifier, AlertService, ErrorNotifierService,
        { provide: CasesService, useValue: { createEvent } },
        { provide: WorkAllocationService, useValue: {} },
        { provide: AbstractAppConfig, useValue: {} },
        ...translationProviders(new BehaviorSubject<'en' | 'cy'>('en'))
      ]
    });
    connectFixtureViewer(TestBed.inject(Store));
    const caseView = Object.assign(new CaseView(), {
      case_id: '1234123412341234',
      case_type: { id: 'Synthetic', name: 'Synthetic', jurisdiction: { id: 'TEST', name: 'Test' } },
      tabs: [], metadataFields: [],
      triggers: [{ id: 'queryManagementRaiseQuery', name: 'Raise a query', description: 'Synthetic event' }]
    });
    TestBed.inject(CaseNotifier).announceCase(caseView);

    const fixture = TestBed.createComponent(PaletteHost);
    await renderChanges(fixture);
    const options = fixture.debugElement.query(By.directive(QualifyingQuestionOptionsComponent));
    const answers = fixture.debugElement.query(By.directive(QueryCheckYourAnswersComponent));
    const selection = options.injector.get(QualifyingQuestionService);
    expect(LegacySelection).toBe(QualifyingQuestionService);
    expect(answers.injector.get(QualifyingQuestionService)).toBe(selection);

    const answerComponent = answers.componentInstance as QueryCheckYourAnswersComponent;
    const navigationButtons = Array.from(
      root(fixture).querySelectorAll<HTMLButtonElement>('ccd-query-check-your-answers button')
    ).filter(button => ['Previous', 'Change'].includes(button.textContent?.trim() ?? ''));
    expect(navigationButtons.map(button => button.textContent?.trim())).toEqual(
      expect.arrayContaining(['Previous', 'Change'])
    );
    expect(navigationButtons.every(button => !button.disabled)).toBe(true);

    answerComponent.errorMessages = [{ title: 'Error', description: 'No task to complete was found', fieldId: 'field-id' }];
    await renderChanges(fixture);
    const validationSummary = root(fixture).querySelector<HTMLElement>('.govuk-error-summary');
    expect(validationSummary?.getAttribute('aria-labelledby')).toBe('error-summary-title');
    expect(document.activeElement).toBe(validationSummary);
    expect(validationSummary?.querySelector('a')).toBeNull();
    answerComponent.errorMessages = [];
    answerComponent.error = { message: 'The event could not be created' };
    await renderChanges(fixture);
    const submissionSummary = root(fixture).querySelector<HTMLElement>('.error-summary');
    expect(submissionSummary?.getAttribute('aria-labelledby')).toBe('event_error-summary-heading');
    expect(document.activeElement).toBe(submissionSummary);
    answerComponent.error = null;
    await renderChanges(fixture);
    Reflect.set(answerComponent, 'pendingTaskCompletion', { taskId: 'task-1', triggerName: 'Respond to query' });
    Reflect.set(answerComponent, 'taskCompletionError', { message: 'Work allocation unavailable' });
    await renderChanges(fixture);
    const taskCompletionSummary = root(fixture).querySelector<HTMLElement>('#task-completion-error-heading')?.parentElement;
    expect(taskCompletionSummary?.textContent).toContain('The response was saved, but the task could not be completed.');
    expect(document.activeElement).toBe(taskCompletionSummary);
    expect(root(fixture).querySelector('button[type="submit"]')?.textContent).toContain('Retry task completion');
    expect(navigationButtons.every(button => button.disabled)).toBe(true);
    Reflect.set(answerComponent, 'pendingTaskCompletion', null);
    Reflect.set(answerComponent, 'taskCompletionError', null);
    await renderChanges(fixture);

    const submit = root(fixture).querySelector<HTMLButtonElement>('ccd-query-check-your-answers button[type="submit"]');
    selection.setQualifyingQuestionSelection(bilingual);
    submit.click();
    await renderChanges(fixture);
    expect(navigationButtons.every(button => button.disabled)).toBe(true);
    expect(selection.getQualifyingQuestionSelection()).toBe(bilingual);
    expect(createEvent).toHaveBeenCalledExactlyOnceWith(caseView, {
      data: fixture.componentInstance.data,
      event: { id: 'queryManagementRaiseQuery', summary: '', description: 'Synthetic event' },
      event_token: 'synthetic-token',
      ignore_warning: false
    });
    const error = { status: 500, message: 'Synthetic submission failure' };
    first.error(error);
    await renderChanges(fixture);
    expect(errorLog).toHaveBeenCalledExactlyOnceWith('Error in query management API calls.', { error });
    expect(scroll).toHaveBeenCalledOnce();
    expect(root(fixture).textContent).toContain(error.message);
    expect(navigationButtons.every(button => !button.disabled)).toBe(true);
    expect(fixture.componentInstance.submitted).toEqual([]);
    expect(selection.getQualifyingQuestionSelection()).toBe(bilingual);

    submit.click();
    expect(createEvent).toHaveBeenCalledTimes(2);
    expect(selection.getQualifyingQuestionSelection()).toBe(bilingual);
    retry.next({ data: fixture.componentInstance.data });
    retry.complete();
    await renderChanges(fixture);
    expect(fixture.componentInstance.submitted).toEqual([true]);
    expect(selection.getQualifyingQuestionSelection()).toBeNull();
    TestBed.inject(HttpTestingController).verify();
  });
});

describe('Query check-your-answers contracts', () => {
  const component = (overrides: Record<string, unknown> = {}) => Object.assign(
    Object.create(QueryCheckYourAnswersComponent.prototype),
    {
      logger: { error: vi.fn(), warn: vi.fn() },
      RESPOND_TO_QUERY_EVENT_TRIGGER_ID: 'queryManagementRespondQuery',
      formGroup: new FormGroup({ attachments: new FormControl([]) }),
      queryCreateContext: QueryCreateContext.NEW_QUERY,
      qmCaseQueriesCollectionData: { caseQueries: { partyName: 'Synthetic party' } },
      caseDetails: { case_id: 'case-1' },
      caseViewTrigger: { id: 'raise-query', name: 'Raise query', description: 'Synthetic trigger' },
      isSubmitting: false,
      eventData: { event_token: 'token' },
      qualifyingQuestionService: { clearQualifyingQuestionSelection: vi.fn() },
      casesService: { createEvent: vi.fn() },
      workAllocationService: { completeTask: vi.fn() },
      queryManagementService: { setCaseQueriesCollectionData: vi.fn() },
      route: { snapshot: { queryParams: {}, params: {} } },
      router: { navigate: vi.fn() },
      errorNotifierService: { announceError: vi.fn() },
      alertService: { error: vi.fn() },
      callbackErrorsSubject: new Subject(),
      backClicked: { emit: vi.fn() },
      querySubmitted: { emit: vi.fn() },
      callbackConfirmationMessage: { emit: vi.fn() },
      createEventResponse: { emit: vi.fn() },
      ...overrides
    }
  ) as QueryCheckYourAnswersComponent;

  it('maps attachments only when present and identifies callback errors', () => {
    const current = component();
    (current as unknown as { getDocumentAttachments: () => void }).getDocumentAttachments();
    expect(current.attachments).toBeUndefined();
    expect(current.isServiceErrorFound({ callbackErrors: ['failure'] })).toBe(true);
    expect(current.isServiceErrorFound({ callbackErrors: [] })).toBe(false);

    current.formGroup.get('attachments')?.setValue([{ id: 'doc-1', document_url: '/document/1' }]);
    (current as unknown as { getDocumentAttachments: () => void }).getDocumentAttachments();
    expect(current.attachments).toHaveLength(1);
  });

  it('routes authorization failures away and returns callback errors to the caller', () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const current = component();
    const callbackError = { status: 500, callbackErrors: ['rejected'] };
    const received: unknown[] = [];
    current.callbackErrorsSubject.subscribe(value => received.push(value));
    (current as unknown as { handleError: (error: unknown) => void }).handleError(callbackError);
    expect(received).toEqual([callbackError]);
    expect(current.error).toBeNull();
    expect(current.isSubmitting).toBe(false);

    (current as unknown as { handleError: (error: unknown) => void }).handleError({ status: 401 });
    expect((current as unknown as { router: { navigate: ReturnType<typeof vi.fn> } }).router.navigate)
      .toHaveBeenCalledWith(['/', 'service-down']);
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it('ignores duplicate submits and emits the successful create-event response', () => {
    const current = component({ isSubmitting: true });
    current.submit();
    const casesService = (current as unknown as { casesService: { createEvent: ReturnType<typeof vi.fn> } }).casesService;
    expect(casesService.createEvent).not.toHaveBeenCalled();

    current.isSubmitting = false;
    const response = {
      after_submit_callback_response: { confirmation_body: 'Saved', confirmation_header: 'Complete' },
      data: { caseQueries: { partyName: 'Returned party' } }
    };
    casesService.createEvent.mockReturnValue(of(response));
    current.submit();

    expect(current.querySubmitted.emit).toHaveBeenCalledWith(true);
    expect((current as unknown as { qualifyingQuestionService: { clearQualifyingQuestionSelection: ReturnType<typeof vi.fn> } })
      .qualifyingQuestionService.clearQualifyingQuestionSelection).toHaveBeenCalledOnce();
    expect(current.callbackConfirmationMessage.emit).toHaveBeenCalledWith({ body: 'Saved', header: 'Complete' });
    expect(current.createEventResponse.emit).toHaveBeenCalledWith(response.data.caseQueries);
    expect(current.isSubmitting).toBe(false);
  });

  it('submits a new query under the resolved field with or without existing messages', () => {
    const existingMessage = { id: 'existing-row', value: { id: 'messageId1' } };
    const formGroup = new FormGroup({
      subject: new FormControl('New query subject'),
      body: new FormControl('New query details'),
      attachments: new FormControl([]),
      isHearingRelated: new FormControl(false),
      hearingDate: new FormControl(null)
    });
    for (const hasExisting of [true, false]) {
      const service = new QueryManagementService({ navigate: vi.fn() } as never, {
        getItem: () => JSON.stringify({ name: 'Applicant Ada', id: 'applicant-1', roles: ['pui-case-manager'] })
      } as never);
      service.fieldId = 'someFieldId';
      service.caseQueriesCollections = hasExisting
        ? [{ partyName: 'Existing party', roleOnCase: '', caseMessages: [existingMessage] }] as never
        : [];
      const data = service.generateCaseQueriesCollectionData(formGroup, QueryCreateContext.NEW_QUERY, {} as never);
      const createEvent = vi.fn(() => of({ data }));
      const current = component({ formGroup, casesService: { createEvent }, qmCaseQueriesCollectionData: data });

      current.submit();

      const collection = data.someFieldId;
      expect(Object.keys(data)).toEqual(['someFieldId']);
      expect(collection.partyName).toBe(hasExisting ? 'Existing party' : 'Applicant Ada');
      expect(collection.caseMessages).toHaveLength(hasExisting ? 2 : 1);
      expect(collection.caseMessages[0]).toMatchObject({
        id: null,
        value: { subject: 'New query subject', body: 'New query details' }
      });
      expect(collection.caseMessages.slice(1)).toEqual(hasExisting ? [existingMessage] : []);
      expect(createEvent).toHaveBeenCalledExactlyOnceWith({ case_id: 'case-1' }, {
        data,
        event: { id: 'raise-query', summary: '', description: 'Synthetic trigger' },
        event_token: 'token',
        ignore_warning: false
      });
      expect(current.createEventResponse.emit).toHaveBeenCalledExactlyOnceWith(collection);
    }
  });

  it('rejects a response without a matching task and completes the task when one exists', () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const current = component({ queryCreateContext: QueryCreateContext.RESPOND, filteredTasks: [] });
    current.submit();
    expect(current.errorMessages[0].description).toBe('No task to complete was found');
    expect(current.isSubmitting).toBe(false);
    expect((current as unknown as { casesService: { createEvent: ReturnType<typeof vi.fn> } }).casesService.createEvent)
      .not.toHaveBeenCalled();

    const responding = component({
      queryCreateContext: QueryCreateContext.RESPOND,
      filteredTasks: [{ id: 'task-1' }],
      casesService: { createEvent: vi.fn(() => of({ data: { caseQueries: { partyName: 'Updated' } } })) },
      workAllocationService: { completeTask: vi.fn(() => of(undefined)) }
    });
    responding.submit();
    expect((responding as unknown as { workAllocationService: { completeTask: ReturnType<typeof vi.fn> } })
      .workAllocationService.completeTask).toHaveBeenCalledWith('task-1', 'Raise query');
    expect(responding.querySubmitted.emit).toHaveBeenCalledWith(true);
    expect(responding.createEventResponse.emit).toHaveBeenCalledWith({ partyName: 'Updated' });
    expect(scroll).toHaveBeenCalledOnce();
  });

  it('retries task completion after a saved response without creating the response again', () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const response = { data: { caseQueries: { partyName: 'Responded party' } } };
    const createEvent = vi.fn(() => of(response));
    const failure = { status: 503, message: 'Work allocation unavailable' };
    const completeTask = vi.fn()
      .mockReturnValueOnce(throwError(() => failure))
      .mockReturnValueOnce(of(undefined));
    const current = component({
      queryCreateContext: QueryCreateContext.RESPOND,
      filteredTasks: [{ id: 'task-1' }],
      casesService: { createEvent },
      workAllocationService: { completeTask }
    });

    current.submit();
    expect(createEvent).toHaveBeenCalledOnce();
    expect(completeTask).toHaveBeenCalledOnce();
    expect(current.isSubmitting).toBe(false);
    expect(current.error).toBeNull();
    expect((current as unknown as { taskCompletionError?: { message?: string } }).taskCompletionError).toEqual(failure);
    current.goBack();
    expect(current.backClicked.emit).not.toHaveBeenCalled();

    current.submit();
    expect(createEvent).toHaveBeenCalledOnce();
    expect(completeTask).toHaveBeenCalledTimes(2);
    expect(current.querySubmitted.emit).toHaveBeenCalledWith(true);
    expect(current.isSubmitting).toBe(false);
    expect((current as unknown as { taskCompletionError?: unknown }).taskCompletionError).toBeNull();
    expect(scroll).toHaveBeenCalledOnce();
  });

  it('loads the response trigger, filters matching tasks and emits back navigation', () => {
    const caseDetails = {
      case_id: 'case-2', case_type: { id: 'T', jurisdiction: { id: 'J' } },
      triggers: [{ id: 'queryManagementRespondQuery', name: 'Respond to query' }]
    };
    const tasks = [{ id: 'task-1' }, { id: 'task-2' }];
    const getTasks = vi.fn(() => of({ tasks }));
    const setCaseQueriesCollectionData = vi.fn();
    const current = component({
      queryCreateContext: QueryCreateContext.RESPOND,
      route: { snapshot: { queryParams: { tid: 'task-2' }, params: { dataid: 'message-2' } } },
      caseNotifier: { caseView: of(caseDetails) },
      workAllocationService: { getTasksByCaseIdAndEventId: getTasks, completeTask: vi.fn() },
      queryManagementService: { setCaseQueriesCollectionData },
      eventData: { event_token: 'event-token' }
    });

    current.ngOnInit();

    expect(getTasks).toHaveBeenCalledExactlyOnceWith('queryManagementRespondQuery', 'case-2', 'T', 'J');
    expect(current.filteredTasks).toEqual([{ id: 'task-2' }]);
    expect(current.readyToSubmit).toBe(true);
    expect(setCaseQueriesCollectionData).toHaveBeenCalledExactlyOnceWith(
      current.eventData, QueryCreateContext.RESPOND, caseDetails, 'message-2'
    );
    current.goBack();
    expect(current.backClicked.emit).toHaveBeenCalledExactlyOnceWith(true);
    current.ngOnDestroy();

    const singleTaskCurrent = component({
      queryCreateContext: QueryCreateContext.RESPOND,
      route: { snapshot: { queryParams: { tid: 'task-only' }, params: {} } },
      caseNotifier: { caseView: of(caseDetails) },
      workAllocationService: { getTasksByCaseIdAndEventId: vi.fn(() => of({ tasks: [{ id: 'task-only' }] })) }
    });
    singleTaskCurrent.ngOnInit();
    expect(singleTaskCurrent.filteredTasks).toEqual([{ id: 'task-only' }]);
    expect(singleTaskCurrent.readyToSubmit).toBe(true);

    const mismatchedSingleTask = component({
      queryCreateContext: QueryCreateContext.RESPOND,
      route: { snapshot: { queryParams: { tid: 'requested-task' }, params: {} } },
      caseNotifier: { caseView: of(caseDetails) },
      workAllocationService: { getTasksByCaseIdAndEventId: vi.fn(() => of({ tasks: [{ id: 'other-task' }] })) }
    });
    mismatchedSingleTask.ngOnInit();
    expect(mismatchedSingleTask.filteredTasks).toEqual([]);
    expect(mismatchedSingleTask.readyToSubmit).toBe(true);

    const noTaskIdCurrent = component({
      queryCreateContext: QueryCreateContext.RESPOND,
      route: { snapshot: { queryParams: {}, params: {} } },
      caseNotifier: { caseView: of(caseDetails) },
      workAllocationService: { getTasksByCaseIdAndEventId: vi.fn(() => of({ tasks })) }
    });
    noTaskIdCurrent.ngOnInit();
    expect(noTaskIdCurrent.filteredTasks).toBeUndefined();
    expect(noTaskIdCurrent.readyToSubmit).toBeUndefined();
  });

  it('resolves the route message to its collection through the Query Check Your Answers service boundary', () => {
    const service = new QueryManagementService({ navigate: vi.fn() } as never, { getItem: vi.fn(() => null) } as never);
    Object.defineProperty(service, 'logger', { value: { error: vi.fn(), warn: vi.fn() } });
    const caseDetails = {
      case_id: 'case-3', case_type: { id: 'T', jurisdiction: { id: 'FAMILY' } }, triggers: [] as never[]
    };
    const eventData = {
      case_fields: [
        {
          id: 'unrelated', field_type: { id: 'CaseQueriesCollection', type: 'Complex' }, display_context: 'OPTIONAL',
          value: { partyName: 'Other party', caseMessages: [{ id: 'other-row', value: { id: 'other-message' } }] }
        },
        {
          id: 'target', field_type: { id: 'CaseQueriesCollection', type: 'Complex' }, display_context: 'OPTIONAL',
          value: { partyName: 'Target party', caseMessages: [{ id: 'target-row', value: { id: 'target-message' } }] }
        }
      ]
    };
    const current = component({
      queryCreateContext: QueryCreateContext.FOLLOWUP,
      route: { snapshot: { queryParams: {}, params: { dataid: 'target-message' } } },
      caseNotifier: { caseView: of(caseDetails) },
      queryManagementService: service,
      eventData
    });

    current.ngOnInit();

    expect(current.messageId).toBe('target-message');
    expect(service.fieldId).toBe('target');
    expect(service.caseQueriesCollections).toEqual([eventData.case_fields[1].value]);
    current.ngOnDestroy();
  });

  it('clears stale query collection state when Check Your Answers initializes without event data', () => {
    const service = new QueryManagementService({ navigate: vi.fn() } as never, { getItem: vi.fn(() => null) } as never);
    Object.defineProperty(service, 'logger', { value: { error: vi.fn(), warn: vi.fn() } });
    service.fieldId = 'previous-case';
    service.caseQueriesCollections = [{ partyName: 'Previous party', roleOnCase: '', caseMessages: [] }];
    const current = component({
      queryCreateContext: QueryCreateContext.FOLLOWUP,
      caseNotifier: { caseView: of({ case_id: 'case-4', case_type: { id: 'T', jurisdiction: { id: 'FAMILY' } }, triggers: [] as never[] }) },
      queryManagementService: service,
      eventData: null
    });

    current.ngOnInit();

    expect(service.fieldId).toBe('');
    expect(service.caseQueriesCollections).toEqual([]);
    current.ngOnDestroy();
  });

  it('keeps response-task authorization failures local and reports other request errors', () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const caseDetails = {
      case_id: 'case-2', case_type: { id: 'T', jurisdiction: { id: 'J' } },
      triggers: [{ id: 'queryManagementRespondQuery', name: 'Respond to query' }]
    };
    const authorizationError = { status: 401, message: 'Unauthorized' };
    const authorizationNotifier = { announceError: vi.fn() };
    const authorization = component({
      queryCreateContext: QueryCreateContext.RESPOND,
      caseNotifier: { caseView: of(caseDetails) },
      workAllocationService: { getTasksByCaseIdAndEventId: vi.fn(() => throwError(() => authorizationError)) },
      errorNotifierService: authorizationNotifier
    });
    authorization.ngOnInit();
    expect(authorization.readyToSubmit).toBe(false);
    expect(authorization.errorMessages[0].description).toContain('try again later');
    expect(authorizationNotifier.announceError).not.toHaveBeenCalled();

    const serviceError = { status: 503, message: 'Unavailable' };
    const reported: unknown[] = [];
    const serviceErrorNotifier = { announceError: vi.fn() };
    const serviceErrorAlert = { error: vi.fn() };
    const current = component({
      queryCreateContext: QueryCreateContext.RESPOND,
      caseNotifier: { caseView: of(caseDetails) },
      workAllocationService: { getTasksByCaseIdAndEventId: vi.fn(() => throwError(() => serviceError)) },
      errorNotifierService: serviceErrorNotifier,
      alertService: serviceErrorAlert
    });
    current.callbackErrorsSubject.subscribe(error => reported.push(error));
    current.ngOnInit();
    expect(current.readyToSubmit).toBe(false);
    expect(serviceErrorNotifier.announceError).toHaveBeenCalledExactlyOnceWith(serviceError);
    expect(serviceErrorAlert.error).toHaveBeenCalledExactlyOnceWith({ phrase: 'Unavailable' });
    expect(reported).toEqual([serviceError]);
    expect(scroll).toHaveBeenCalledTimes(2);
    authorization.ngOnDestroy();
    current.ngOnDestroy();
  });
});
