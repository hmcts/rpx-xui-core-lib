import { provideHttpClient } from '@angular/common/http';
import { Component, importProvidersFrom, inject } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { QualifyingQuestionService, QueryQualificationModule } from '@hmcts/rpx-xui-core-lib/case/query-qualification';
import type { QualifyingQuestion } from '@hmcts/rpx-xui-core-lib/case/query-qualification';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { of } from 'rxjs';

@Component({
  selector: 'core-test-host',
  imports: [QueryQualificationModule],
  template: `
    @if (detail) {
      <ccd-qualifying-question-detail [qualifyingQuestion]="detail"></ccd-qualifying-question-detail>
      <button type="button" (click)="translation.language = 'cy'">Cymraeg</button>
      <button type="button" (click)="back()">Back to options</button>
    } @else {
      <ccd-qualifying-question-options [qualifyingQuestionsControl]="control"
        [qualifyingQuestions$]="questions" (questionSelected)="select($event)">
      </ccd-qualifying-question-options>
      <button type="button" (click)="next()">Continue</button>
    }
    <output aria-label="Selected option">{{ selection.getQualifyingQuestionSelection()?.name }}</output>
  `
})
class QualificationGallery {
  readonly selection = inject(QualifyingQuestionService);
  readonly translation = inject(RpxTranslationService);
  readonly control = new FormControl<QualifyingQuestion | null>(null, Validators.required);
  readonly questions = of<QualifyingQuestion[]>([
    { name: 'Bilingual help', markdown: '## English guidance', markdown_cy: '## Canllawiau Cymraeg', url: '' },
    { name: 'English-only help', markdown: '## English-only guidance', url: '' }
  ]);
  detail: QualifyingQuestion | null = null;

  select(value: QualifyingQuestion): void {
    this.selection.setQualifyingQuestionSelection(value);
  }

  next(): void {
    this.control.markAsTouched();
    if (this.control.valid) this.detail = this.control.value;
  }

  back(): void {
    this.control.reset();
    this.detail = null;
  }
}

export function startQualificationGallery() {
  return bootstrapApplication(QualificationGallery, {
    providers: [
      provideHttpClient(),
      provideRouter([], withDisabledInitialNavigation()),
      provideCoreMarkdown(),
      importProvidersFrom(RpxTranslationModule.forRoot({
        baseUrl: '/translations', debounceTimeMs: 10, validity: { days: 1 }, testMode: false
      }))
    ]
  });
}
