import { Component, Input } from '@angular/core';
import type { QualifyingQuestion } from '../../../models/qualifying-questions/qualifying-question.model';

@Component({
  selector: 'ccd-qualifying-question-detail',
  templateUrl: './qualifying-question-detail.component.html',
  styleUrls: ['./qualifying-question-detail.component.scss'],
  standalone: false
})
export class QualifyingQuestionDetailComponent {
  @Input() public qualifyingQuestion: QualifyingQuestion;
}
