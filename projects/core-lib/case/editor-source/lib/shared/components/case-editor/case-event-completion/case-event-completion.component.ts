import { Component, EventEmitter, InjectionToken, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { StateMachine } from '@edium/fsm';
import { AlertService } from '../../../services/alert/alert.service';
import { SessionStorageService } from '../../../services/session/session-storage.service';
import { EventCompletionParams } from '../domain/event-completion-params.model';
import { EventCompletionTaskStates } from '../domain/event-completion-task-states.model';
import { EventCompletionComponentEmitter, EventCompletionStateMachineContext } from '../domain/event-completion-state-machine-context.model';
import { EventCompletionStateMachineService } from '../services/event-completion-state-machine.service';
import { WorkAllocationService } from '../services/work-allocation.service';

export const COMPONENT_PORTAL_INJECTION_TOKEN = new InjectionToken<CaseEventCompletionComponent>('');

@Component({
  selector: 'ccd-case-event-completion',
  templateUrl: './case-event-completion.html',
  standalone: false
})
export class CaseEventCompletionComponent implements OnChanges, EventCompletionComponentEmitter {
  @Input()
  public eventCompletionParams: EventCompletionParams;

  @Output()
  public eventCanBeCompleted: EventEmitter<boolean> = new EventEmitter();

  @Output()
  // A disabled WA service can answer synchronously during the parent's change-detection pass.
  public taskCheckFailed = new EventEmitter<void>(true);

  eventCompletionTaskStates = EventCompletionTaskStates;

  public stateMachine: StateMachine;
  public context: EventCompletionStateMachineContext;
  public taskState: EventCompletionTaskStates;

  constructor(private readonly service: EventCompletionStateMachineService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly sessionStorageService: SessionStorageService,
    private readonly workAllocationService: WorkAllocationService,
    private readonly alertService: AlertService) {
  }

  public ngOnChanges(changes?: SimpleChanges): void {
    if (changes.eventCompletionParams?.currentValue) {
      // Setup the context
      this.context = {
        task: this.eventCompletionParams.task,
        caseId: this.eventCompletionParams.caseId,
        eventId: this.eventCompletionParams.eventId,
        reassignedTask: null,
        router: this.router,
        route: this.route,
        sessionStorageService: this.sessionStorageService,
        workAllocationService: this.workAllocationService,
        alertService: this.alertService,
        canBeCompleted: false,
        component: this
      };
      // Initialise state machine
      this.stateMachine = this.service.initialiseStateMachine(this.context);
      // Create states
      this.service.createStates(this.stateMachine);
      // Add transitions for the states
      this.service.addTransitions();
      // Start state machine
      this.service.startStateMachine(this.stateMachine);
    }
  }

  public setTaskState(taskState: number): void {
    this.taskState = taskState;
  }

  public setEventCanBeCompleted(completable: boolean) {
    // note: event not completed from here as will then skip task completion
    if (!completable) {
      // if event cannot be completed ensure that this is communicated
      // otherwise this will be handled via onchanges
      this.eventCanBeCompleted.emit(completable);
    }
  }

  public continueWithoutTask(completable: boolean): void {
    if (completable) {
      this.eventCanBeCompleted.emit(true);
    }
  }
}
