import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { FieldReadModule } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationPipeModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { QualifyingQuestionDetailComponent } from './lib/components/qualifying-questions/qualifying-question-detail/qualifying-question-detail.component';
import { QualifyingQuestionOptionsComponent } from './lib/components/qualifying-questions/qualifying-question-options/qualifying-question-options.component';
import { TranslatedMarkdownModule } from './lib/directives/welsh-translated-markdown/welsh-translated-markdown.module';
import { QualifyingQuestionService } from './lib/services/qualifying-question.service';

const components = [QualifyingQuestionDetailComponent, QualifyingQuestionOptionsComponent];

@NgModule({
  imports: [CommonModule, ReactiveFormsModule, FieldReadModule, RpxTranslationPipeModule, TranslatedMarkdownModule],
  declarations: components,
  exports: components,
  providers: [QualifyingQuestionService]
})
export class QueryQualificationModule {}
