import { QueryQualificationModule, QualifyingQuestionOptionsComponent, QualifyingQuestionDetailComponent, QualifyingQuestionService, QualifyingQuestionsErrorMessage } from '@hmcts/rpx-xui-core-lib/case/query-qualification';
import type { CaseTypeQualifyingQuestions, QualifyingQuestion } from '@hmcts/rpx-xui-core-lib/case/query-qualification';

const question: QualifyingQuestion = { name: 'Urgent query', markdown: 'Check the details', markdown_cy: 'Manylion', url: '/query' };
const questions: CaseTypeQualifyingQuestions = { Civil: [question] };

export const publicEntries = [
  QueryQualificationModule, QualifyingQuestionOptionsComponent, QualifyingQuestionDetailComponent,
  QualifyingQuestionService, QualifyingQuestionsErrorMessage, questions,
];
