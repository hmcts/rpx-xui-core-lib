import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Optional, Output } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { CaseEventData } from '../../../domain/case-event-data.model';
import { CaseEventTrigger } from '../../../domain/case-view/case-event-trigger.model';
import { CaseView } from '../../../domain/case-view/case-view.model';
import { HttpError } from '../../../domain/http/http-error.model';
import { AlertService } from '../../../services/alert/alert.service';
import { CasesService } from '../services/cases.service';
import { EventTriggerService } from '../services/event-trigger.service';



@Component({
  selector: 'ccd-case-progress',
  templateUrl: 'case-progress.component.html',
  standalone: false
})
export class CaseProgressComponent implements OnInit {
  @Input()
  public case: string;

  @Input()
  public event: string;

  @Output()
  // Preserve the Toolkit public contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public cancelled: EventEmitter<any> = new EventEmitter();

  @Output()
  // Preserve the Toolkit public contract until consumer migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public submitted: EventEmitter<any> = new EventEmitter();

  public caseDetails: CaseView;
  public eventTrigger: CaseEventTrigger;

  constructor(
    private readonly casesService: CasesService,
    private readonly alertService: AlertService,
    private readonly eventTriggerService: EventTriggerService,
    @Optional() private readonly changeDetectorRef?: ChangeDetectorRef
  ) {}

  public ngOnInit(): void {
    // tslint:disable-next-line: prefer-const
    this.casesService.getCaseViewV2(this.case).toPromise()
      .then(caseView => {
        this.caseDetails = caseView;
        return this.casesService.getEventTrigger(undefined, this.event, caseView.case_id).toPromise();
      })
      .then(eventTrigger => {
        this.eventTriggerService.announceEventTrigger(eventTrigger);
        this.eventTrigger = eventTrigger;
        this.changeDetectorRef?.markForCheck();
      })
      .catch((error: HttpError) => {
        this.alertService.error({ phrase: error.message });
        return throwError(error);
      });
  }

  public submit(): (sanitizedEditForm: CaseEventData) => Observable<object> {
    return (sanitizedEditForm: CaseEventData) =>
      this.casesService.createEvent(this.caseDetails, sanitizedEditForm);
  }

  public validate(): (sanitizedEditForm: CaseEventData, pageId: string) => Observable<object> {
    return (sanitizedEditForm: CaseEventData, pageId: string) => this.casesService.validateCase(
      this.caseDetails.case_type.id,
      sanitizedEditForm,
      pageId);
  }

  public emitCancelled(event: unknown): void {
    this.cancelled.emit(event);
  }

  public emitSubmitted(event: unknown): void {
    this.submitted.emit(event);
  }

  public isDataLoaded(): boolean {
    return this.eventTrigger && this.caseDetails ? true : false;
  }
}
