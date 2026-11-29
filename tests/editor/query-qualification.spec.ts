import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, EnvironmentInjector, NgModule, createNgModule } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';
import { AbstractAppConfig, CaseEventTrigger, CaseField, CaseNotifier, CaseView, CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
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
import { BehaviorSubject, Subject, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseEditorModule } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-editor.module';
import { WorkAllocationService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/work-allocation.service';
import { DialogsModule } from '../../projects/core-lib/case/editor-source/lib/shared/components/dialogs/dialogs.module';
import { PaletteModule } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/palette.module';
import { QueryCheckYourAnswersComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/query-check-your-answers/query-check-your-answers.component';
import { QualifyingQuestionService as LegacySelection } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/services/qualifying-question.service';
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
    @if (detail) {
      <ccd-qualifying-question-detail [qualifyingQuestion]="detail"></ccd-qualifying-question-detail>
    }
  `
})
class QualificationHost {
  readonly control = new FormControl<QualifyingQuestion>(null, Validators.required);
  readonly options = of(questions.Synthetic);
  readonly selected: QualifyingQuestion[] = [];
  detail?: QualifyingQuestion;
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
  it('renders the required option error and emits the selected radio option', async () => {
    TestBed.configureTestingModule({
      imports: [QualificationHostModule],
      providers: [provideRouter([]), ...translationProviders(new BehaviorSubject<'en' | 'cy'>('en'))]
    });
    const fixture = TestBed.createComponent(QualificationHost);
    await renderChanges(fixture);

    expect(root(fixture).querySelector('.govuk-error-message')).toBeNull();
    fixture.componentInstance.control.markAsTouched();
    await renderChanges(fixture);
    expect(root(fixture).querySelector('.govuk-error-message')?.textContent).toContain(QualifyingQuestionsErrorMessage.SELECT_AN_OPTION);

    const radio = root(fixture).querySelector<HTMLInputElement>('input[id="Bilingual help"]');
    expect(radio?.labels?.[0].textContent.trim()).toBe('Bilingual help');
    radio.click();
    await renderChanges(fixture);
    expect(fixture.componentInstance.control.value).toBe(bilingual);
    expect(fixture.componentInstance.selected).toEqual([bilingual]);
    expect(root(fixture).querySelector('.govuk-error-message')).toBeNull();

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
    const fallback = TestBed.createComponent(QualificationHost);
    fallback.componentInstance.detail = englishOnly;
    await renderChanges(fallback);
    await expect.poll(() => root(fallback).querySelector('ccd-markdown h2')?.textContent).toBe('English fallback');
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

    const submit = root(fixture).querySelector<HTMLButtonElement>('ccd-query-check-your-answers button[type="submit"]');
    selection.setQualifyingQuestionSelection(bilingual);
    submit.click();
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
