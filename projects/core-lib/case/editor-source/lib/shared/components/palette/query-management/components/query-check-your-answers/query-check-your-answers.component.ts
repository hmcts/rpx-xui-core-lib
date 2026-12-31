import { ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Optional, Output } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subject, Subscription } from 'rxjs';
import { switchMap, take } from 'rxjs/operators';
import {
  CaseEventTrigger,
  CaseView,
  CaseViewTrigger,
  ErrorMessage,
  HttpError
} from '../../../../../../../lib/shared/domain';
import { EventCompletionParams } from '../../../../case-editor/domain/event-completion-params.model';
import { CaseNotifier, CasesService, WorkAllocationService } from '../../../../case-editor/services';
import { CaseQueriesCollection, QmCaseQueriesCollection, QueryCreateContext, QueryListItem, QueryMessageDocument } from '../../models';
import { QueryManagementUtils } from '../../utils/query-management.utils';
import { QualifyingQuestionService } from '@hmcts/rpx-xui-core-lib/case/query-qualification';
import { Task } from '../../../../../domain/work-allocation/Task';
import { QueryManagementService } from '../../services/query-management.service';
import {
  AlertService,
  ErrorNotifierService,
  StructuredLoggerService
} from '../../../../../services';

@Component({
  selector: 'ccd-query-check-your-answers',
  templateUrl: './query-check-your-answers.component.html',
  styleUrls: ['./query-check-your-answers.component.scss'],
  standalone: false
})
export class QueryCheckYourAnswersComponent implements OnInit, OnDestroy {
  private readonly logger = new StructuredLoggerService();

  private readonly RAISE_A_QUERY_EVENT_TRIGGER_ID = 'queryManagementRaiseQuery';
  private readonly RESPOND_TO_QUERY_EVENT_TRIGGER_ID = 'queryManagementRespondQuery';

  public static readonly TRIGGER_TEXT_CONTINUE = 'Ignore Warning and Continue';
  public static readonly TRIGGER_TEXT_START = 'Continue';

  public readonly FIELD_TYPE_COMPLEX = 'Complex';
  public readonly DISPLAY_CONTEXT_READONLY = 'READONLY';
  public readonly QM_SELECT_FIRST_COLLECTION = 'selectFirstCollection';
  public readonly QM_COLLECTION_PROMPT = 'promptQmCollection';
  public readonly CIVIL_JURISDICTION = 'CIVIL';

  public triggerTextStart = QueryCheckYourAnswersComponent.TRIGGER_TEXT_START;
  public triggerTextIgnoreWarnings = QueryCheckYourAnswersComponent.TRIGGER_TEXT_CONTINUE;

  @Input() public formGroup: FormGroup;
  @Input() public queryItem: QueryListItem;
  @Input() public queryCreateContext: QueryCreateContext;
  @Input() public eventData: CaseEventTrigger | null = null;
  @Input() public multipleFollowUpFeature: boolean;
  @Input() public qmCaseQueriesCollectionData: QmCaseQueriesCollection;
  @Output() public backClicked = new EventEmitter<boolean>();
  @Output() public querySubmitted = new EventEmitter<boolean>();
  @Output() public callbackConfirmationMessage = new EventEmitter<{ [key: string]: string }>();
  @Output() public createEventResponse = new EventEmitter<CaseQueriesCollection>();

  private caseViewTrigger: CaseViewTrigger;
  public caseDetails: CaseView;
  private tid: string;
  private createEventSubscription: Subscription;
  private searchTasksSubscription: Subscription;
  protected pendingTaskCompletion: { taskId: string; triggerName: string } | null = null;

  public queryCreateContextEnum = QueryCreateContext;
  public eventCompletionParams: EventCompletionParams;
  public caseQueriesCollections: CaseQueriesCollection[];
  public fieldId: string;
  public attachments: QueryMessageDocument[];

  public errorMessages: ErrorMessage[] = [];
  public taskCompletionError: HttpError | null = null;
  public filteredTasks: Task[] = [];
  public readyToSubmit: boolean;
  public isSubmitting: boolean = false;
  public messageId: string;
  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public callbackErrorsSubject: Subject<any> = new Subject();

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public error: any;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly casesService: CasesService,
    private readonly caseNotifier: CaseNotifier,
    private readonly workAllocationService: WorkAllocationService,
    private readonly qualifyingQuestionService: QualifyingQuestionService,
    private queryManagementService: QueryManagementService,
    private readonly errorNotifierService: ErrorNotifierService,
    private readonly alertService: AlertService,
    @Optional() private readonly changeDetectorRef?: ChangeDetectorRef,
  ) {}

  public ngOnInit(): void {
    this.tid = this.route.snapshot.queryParams?.tid;
    this.messageId= this.route.snapshot.params.dataid;

    this.caseNotifier.caseView.pipe(take(1)).subscribe((caseDetails) => {
      this.caseDetails = caseDetails;

      // Find the appropriate event trigger based on the queryCreateContext
      this.caseViewTrigger = this.caseDetails.triggers.find((trigger) =>
        this.queryCreateContext !== QueryCreateContext.RESPOND
        // If the context is not 'RESPOND', find the trigger with the ID for raising a query
          ? trigger.id === this.RAISE_A_QUERY_EVENT_TRIGGER_ID
        // If the context is 'RESPOND', find the trigger with the ID for responding to a query
          : trigger.id === this.RESPOND_TO_QUERY_EVENT_TRIGGER_ID
      );
    });

    // Get the document attachments
    this.getDocumentAttachments();

    this.setCaseQueriesCollectionData();

    if (this.queryCreateContext === QueryCreateContext.RESPOND) {
      this.searchTasksSubscription = this.workAllocationService.getTasksByCaseIdAndEventId(this.RESPOND_TO_QUERY_EVENT_TRIGGER_ID,
        this.caseDetails.case_id, this.caseDetails.case_type.id, this.caseDetails.case_type.jurisdiction.id)
        .subscribe({
          next: (response: { tasks?: Task[] }) => {
          // Filter task by query id
            if (this.tid) {
              this.filteredTasks = response.tasks?.filter((task: Task) => task.id === this.tid) ?? [];
              this.readyToSubmit = true;
              this.changeDetectorRef?.markForCheck();
            }
          },
          error: (error: HttpError) => {
            this.readyToSubmit = false;
            if (error.status !== 401 && error.status !== 403) {
              this.errorNotifierService.announceError(error);
              this.alertService.error({ phrase: error.message });
              this.logger.error('Error occurred while fetching event data.', { error });
              this.callbackErrorsSubject.next(error);
            } else {
              this.errorMessages = [
                {
                  title: 'Error',
                  description: 'Something unexpected happened. Please try again later.',
                  fieldId: 'field-id'
                }
              ];
            }

            window.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
          }
        });
    } else {
      this.readyToSubmit = true;
    }
  }

  public ngOnDestroy(): void {
    this.createEventSubscription?.unsubscribe();
    this.searchTasksSubscription?.unsubscribe();
    this.callbackErrorsSubject?.unsubscribe();
  }

  public get isBackNavigationDisabled(): boolean {
    return this.isSubmitting || Boolean(this.pendingTaskCompletion);
  }

  public goBack(): void {
    if (!this.isBackNavigationDisabled) {
      this.backClicked.emit(true);
    }
  }

  public submit(): void {
    if (this.isSubmitting) {
      return;
    }

    if (this.pendingTaskCompletion) {
      this.retryTaskCompletion();
      return;
    }

    const data = this.qmCaseQueriesCollectionData;

    // Make sure qmCaseQueriesCollectionData is present and non-empty
    const keys = data && typeof data === 'object' ? Object.keys(data) : [];
    const fieldId = keys.length ? keys[0] : undefined;

    const task = this.queryCreateContext === QueryCreateContext.RESPOND ? this.filteredTasks?.[0] : undefined;
    const triggerName = this.caseViewTrigger?.name;
    if (this.queryCreateContext === QueryCreateContext.RESPOND && (!task?.id || !triggerName)) {
      this.logger.error('No response task or event trigger was found.');
      this.errorMessages = [
        {
          title: 'Error',
          description: 'No task to complete was found',
          fieldId: 'field-id'
        }
      ];
      window.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
      return;
    }

    this.errorMessages = [];
    this.error = null;
    this.taskCompletionError = null;
    const taskCompletion = this.queryCreateContext === QueryCreateContext.RESPOND
      ? { taskId: task!.id, triggerName: triggerName! }
      : null;
    const createEvent$ = this.createEvent(data);

    this.isSubmitting = true;

    if (this.queryCreateContext === QueryCreateContext.RESPOND) {
      this.createEventSubscription = createEvent$.pipe(
        switchMap((createEventResponse) => {
          const confirmationBody = createEventResponse?.after_submit_callback_response?.confirmation_body;
          const confirmationHeader = createEventResponse?.after_submit_callback_response?.confirmation_header;
          this.callbackConfirmationMessage.emit({ body: confirmationBody, header: confirmationHeader });

          // Emit the extracted collection value (or null if not found)
          this.createEventResponse.emit(fieldId ? createEventResponse?.data?.[fieldId] ?? null : null);

          this.pendingTaskCompletion = taskCompletion;
          return this.workAllocationService.completeTask(
            taskCompletion!.taskId,
            taskCompletion!.triggerName
          );
        })
      ).subscribe({
        next: () => {
          this.pendingTaskCompletion = null;
          this.taskCompletionError = null;
          this.finaliseSubmission();
        },
        error: (error) => this.pendingTaskCompletion
          ? this.handleTaskCompletionError(error)
          : this.handleError(error)
      });
    } else {
      this.createEventSubscription = createEvent$.subscribe({
        next: (callbackResponse) => {
          this.finaliseSubmission();
          const confirmationBody = callbackResponse?.after_submit_callback_response?.confirmation_body;
          const confirmationHeader = callbackResponse?.after_submit_callback_response?.confirmation_header;
          this.callbackConfirmationMessage.emit({ body: confirmationBody, header: confirmationHeader });
          this.createEventResponse.emit(fieldId ? callbackResponse?.data?.[fieldId] ?? null : null);
        },
        error: (error) => this.handleError(error)
      });
    }
  }

  private retryTaskCompletion(): void {
    const pending = this.pendingTaskCompletion;
    if (!pending) return;

    this.isSubmitting = true;
    this.taskCompletionError = null;
    this.createEventSubscription = this.workAllocationService.completeTask(pending.taskId, pending.triggerName).subscribe({
      next: () => {
        this.pendingTaskCompletion = null;
        this.finaliseSubmission();
      },
      error: (error) => this.handleTaskCompletionError(error)
    });
  }

  private handleTaskCompletionError(error: HttpError): void {
    this.logger.error('Query response saved but work allocation task completion failed.', { error });
    this.taskCompletionError = error;
    this.error = null;
    this.isSubmitting = false;
    this.changeDetectorRef?.markForCheck();
    window.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
  }

  // Preserve the Toolkit callback response shape until the service contract is typed.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private createEvent(data: object): Observable<any> {
    return this.casesService.createEvent(this.caseDetails, {
      data,
      event: {
        id: this.caseViewTrigger?.id,
        summary: '',
        description: this.caseViewTrigger?.description
      },
      event_token: this.eventData?.event_token,
      ignore_warning: false
    });
  }

  private finaliseSubmission(): void {
    this.querySubmitted.emit(true);
    this.qualifyingQuestionService.clearQualifyingQuestionSelection();
    this.isSubmitting = false;
  }

  private handleError(error: { status?: number }): void {
    this.logger.error('Error in query management API calls.', { error });
    this.isSubmitting = false;

    if (this.isServiceErrorFound(error)){
      this.error = null;
      this.callbackErrorsSubject.next(error);
    } else {
      if (error && error.status !== 401 && error.status !== 403) {
        this.error = error;
        this.changeDetectorRef?.markForCheck();
      } else {
        this.router.navigate(['/', 'service-down']);
      }
    }

    window.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
  }

  private getDocumentAttachments(): void {
    const attachmentsValue = this.formGroup.get('attachments').value;
    if (attachmentsValue && attachmentsValue.length > 0) {
      const documents = attachmentsValue;
      this.attachments = documents.map(QueryManagementUtils.documentToCollectionFormDocument);
    }
  }

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public isServiceErrorFound(error: any): boolean {
    return !!(error?.callbackErrors?.length);
  }

  public setCaseQueriesCollectionData(): void {
    if (!this.eventData) {
      this.logger.warn('Event data not available; skipping collection setup.');
    }

    this.queryManagementService.setCaseQueriesCollectionData(
      this.eventData,
      this.queryCreateContext,
      this.caseDetails,
      this.messageId
    );
  }
}
