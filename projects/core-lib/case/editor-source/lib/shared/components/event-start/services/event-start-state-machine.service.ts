import { Injectable } from '@angular/core';
import { Params } from '@angular/router';
import { State, StateMachine } from '@edium/fsm';
import { CurrentUserService } from '@hmcts/rpx-xui-core-lib/case/current-user';
import { AbstractAppConfig } from '../../../../app.config';
import { isTaskAssignedToUser } from '../models/is-task-assigned-to-user';
import { readEventLanguage } from '../models/read-event-language';
import { EventStartStateMachineContext, EventStartStates } from '../models';
import { TaskEventCompletionInfo } from '../../../domain/work-allocation/Task';
import { CaseEditComponent } from '../../case-editor';

const EVENT_STATE_MACHINE = 'EVENT STATE MACHINE';

@Injectable()
export class EventStartStateMachineService {
  public stateCheckForMatchingTasks: State;
  public stateNoTask: State;
  public stateOneTask: State;
  public stateOneOrMoreTasks: State;
  public stateTaskAssignedToUser: State;
  public stateOneTaskAssignedToUser: State;
  public stateMultipleTasksAssignedToUser: State;
  public stateTaskUnassigned: State;
  public stateFinal: State;

  constructor(private readonly abstractConfig: AbstractAppConfig) {}

  public initialiseStateMachine(context: EventStartStateMachineContext): StateMachine {
    return new StateMachine(EVENT_STATE_MACHINE, { context });
  }

  public createStates(stateMachine: StateMachine): void {
    // Initial state
    this.stateCheckForMatchingTasks = stateMachine.createState(
      EventStartStates.CHECK_FOR_MATCHING_TASKS,
      false,
      this.entryActionForStateCheckForMatchingTasks
    );

    // States based on number of tasks available
    this.stateNoTask = stateMachine.createState(
      EventStartStates.NO_TASK,
      false,
      this.entryActionForStateNoTask
    );
    this.stateOneOrMoreTasks = stateMachine.createState(
      EventStartStates.ONE_OR_MORE_TASKS,
      false,
      this.entryActionForStateOneOrMoreTasks
    );

    // States based on number of tasks assigned to user
    this.stateTaskUnassigned = stateMachine.createState(
      EventStartStates.TASK_UNASSIGNED,
      false,
      this.entryActionForStateTaskUnAssigned
    );
    this.stateTaskAssignedToUser = stateMachine.createState(
      EventStartStates.TASK_ASSIGNED_TO_USER,
      false,
      this.entryActionForStateTaskAssignedToUser
    );
    this.stateOneTaskAssignedToUser = stateMachine.createState(
      EventStartStates.ONE_TASK_ASSIGNED_TO_USER,
      false,
      this.entryActionForStateOneTaskAssignedToUser
    );
    this.stateMultipleTasksAssignedToUser = stateMachine.createState(
      EventStartStates.MULTIPLE_TASKS_ASSIGNED_TO_USER,
      false,
      this.entryActionForStateMultipleTasksAssignedToUser
    );

    // Create final state, the second param isComplete is set to true to make sure state machine finished running
    this.stateFinal = stateMachine.createState(
      EventStartStates.FINAL,
      true,
      this.finalAction
    );
  }

  public addTransitions(): void {
    // Initial transition
    this.addTransitionsForStateCheckForMatchingTasks();

    // Transitions based on number of tasks available
    this.addTransitionsForStateNoTask();
    this.addTransitionsForStateOneOrMoreTasks();

    // Transitions based on number of tasks assigned to user
    this.addTransitionsForStateTaskUnassigned();
    this.addTransitionsForStateTaskAssignedToUser();
    this.addTransitionsForStateOneTaskAssignedToUser();
    this.addTransitionsForStateMultipleTasksAssignedToUser();
  }

  public startStateMachine(stateMachine: StateMachine): void {
    stateMachine.start(this.stateCheckForMatchingTasks);
  }

  /**
   * Initial entry action for state check for matching tasks, decided based on the number of tasks
   */
  public entryActionForStateCheckForMatchingTasks(state: State, context: EventStartStateMachineContext): void {
    const taskCount = context && context.tasks ? context.tasks.length : 0;

    if (taskCount === 0) {
      // Trigger state no task
      state.trigger(EventStartStates.NO_TASK);
    } else {
      // Trigger state one or more tasks
      state.trigger(EventStartStates.ONE_OR_MORE_TASKS);
    }
  }

  public entryActionForStateNoTask(state: State, context: EventStartStateMachineContext): void {
    // Trigger final state to complete processing of state machine
    state.trigger(EventStartStates.FINAL);
    // Navigate to no tasks available error page
    const caseType = context.tasks?.[0]?.case_type_id ?? context.route.snapshot.data.case.case_type.id;
    const jurisdiction = context.tasks?.[0]?.jurisdiction ?? context.route.snapshot.data.case.case_type.jurisdiction.id;
    context.router.navigate([`/cases/case-details/${jurisdiction}/${caseType}/${context.caseId}/no-tasks-available`], { relativeTo: context.route });
  }

  // The state-machine callback retains its original signature.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public entryActionForStateOneOrMoreTasks(state: State, _context: EventStartStateMachineContext): void {
    state.trigger(EventStartStates.TASK_ASSIGNED_TO_USER);
  }

  // The state-machine callback retains its original signature.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public entryActionForStateMultipleTasks(state: State, _context: EventStartStateMachineContext): void {
    state.trigger(EventStartStates.MULTIPLE_TASKS_ASSIGNED_TO_USER);
  }

  public entryActionForStateTaskAssignedToUser(state: State, context: EventStartStateMachineContext): void {
    // Get number of tasks assigned to user
    const userInfo = CurrentUserService.readUserInfo(context.sessionStorageService);
    const assigned = userInfo ? context.tasks.filter(task => isTaskAssignedToUser(task, userInfo)) : [];
    const selected = assigned.find(task => task.id === context.taskId) ?? (assigned.length === 1 ? assigned[0] : undefined);
    if (selected) {
      context.selectedTask = selected;
      state.trigger(EventStartStates.ONE_TASK_ASSIGNED_TO_USER);
    } else {
      state.trigger(assigned.length ? EventStartStates.MULTIPLE_TASKS_ASSIGNED_TO_USER : EventStartStates.TASK_UNASSIGNED);
    }
  }

  public entryActionForStateTaskUnAssigned(state: State, context: EventStartStateMachineContext): void {
    let navigationURL = '';
    let theQueryParams: Params = {};
    if (context.tasks[0].assignee) {
      // Task is assigned to some other user, navigate to task assigned error page
      navigationURL = `/cases/case-details/${context.tasks[0]?.jurisdiction}/${context.tasks[0]?.case_type_id}/${context.caseId}/task-assigned`;
      theQueryParams = context.tasks[0];
    } else {
      // Task is unassigned, navigate to task unassigned error page
      navigationURL = `/cases/case-details/${context.tasks[0]?.jurisdiction}/${context.tasks[0]?.case_type_id}/${context.caseId}/task-unassigned`;
    }

    // Trigger final state to complete processing of state machine
    state.trigger(EventStartStates.FINAL);
    // Navigate
    context.router.navigate([`${navigationURL}`], { queryParams: theQueryParams, relativeTo: context.route });
  }

  public entryActionForStateOneTaskAssignedToUser = (state: State, context: EventStartStateMachineContext): void => {
    // Trigger final state to complete processing of state machine
    state.trigger(EventStartStates.FINAL);

    // Get task assigned to user
    const task = context.selectedTask;
    this.abstractConfig?.logMessage?.(`entryActionForStateOneTaskAssignedToUser: task_state ${task?.task_state} for task id ${task?.id}`);
    // Store task to session
    const currentLanguage = readEventLanguage(context.cookieService);
    const clientContext = {
      client_context: {
        user_task: {
          task_data: task,
          complete_task: true
        },
        user_language: {
          language: currentLanguage
        }
      }
    };
    const userId = CurrentUserService.readUserId(context.sessionStorageService);
    if (!userId) {
      context.router.navigate([`/cases/case-details/${task.jurisdiction}/${task.case_type_id}/${context.caseId}/task-assigned`],
        { queryParams: task, relativeTo: context.route });
      return;
    }
    // Store task to session
    const taskEventCompletionInfo: TaskEventCompletionInfo = {
      caseId: context.caseId,
      eventId: context.eventId,
      userId,
      taskId: task.id,
      createdTimestamp: Date.now()};
    context.sessionStorageService.setItem(CaseEditComponent.TASK_EVENT_COMPLETION_INFO, JSON.stringify(taskEventCompletionInfo));
    // EXUI-2668 - Only add client context when taskEventCompletionInfo is set - stops auto completing incorrect tasks
    context.sessionStorageService.setItem(CaseEditComponent.CLIENT_CONTEXT, JSON.stringify(clientContext));
    // Allow user to perform the event
    context.router.navigate([`/cases/case-details/${task.jurisdiction}/${task.case_type_id}/${context.caseId}/trigger/${context.eventId}`],
      { relativeTo: context.route });
  }

  public entryActionForStateMultipleTasksAssignedToUser(state: State, context: EventStartStateMachineContext): void {
    // Trigger final state to complete processing of state machine
    state.trigger(EventStartStates.FINAL);
    // Navigate to multiple tasks exist error page
    context.router.navigate([`/cases/case-details/${context.tasks[0]?.jurisdiction}/${context.tasks[0]?.case_type_id}/${context.caseId}/multiple-tasks-exist`], { relativeTo: context.route });
  }

  // The state-machine callback retains its original signature.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public finalAction(_state: State): void {
    // Final actions can be performed here, the state machine finished running
    return;
  }

  public addTransitionsForStateCheckForMatchingTasks(): void {
    // No tasks
    this.stateCheckForMatchingTasks.addTransition(
      EventStartStates.NO_TASK,
      this.stateNoTask
    );
    // One task
    this.stateCheckForMatchingTasks.addTransition(
      EventStartStates.ONE_OR_MORE_TASKS,
      this.stateOneOrMoreTasks
    );
  }

  public addTransitionsForStateNoTask(): void {
    this.stateNoTask.addTransition(
      EventStartStates.FINAL,
      this.stateFinal
    );
  }

  public addTransitionsForStateOneOrMoreTasks(): void {
    this.stateOneOrMoreTasks.addTransition(
      EventStartStates.TASK_ASSIGNED_TO_USER,
      this.stateTaskAssignedToUser
    );
  }

  public addTransitionsForStateTaskUnassigned(): void {
    this.stateTaskUnassigned.addTransition(
      EventStartStates.FINAL,
      this.stateFinal
    );
  }

  public addTransitionsForStateTaskAssignedToUser(): void {
    this.stateTaskAssignedToUser.addTransition(
      EventStartStates.ONE_TASK_ASSIGNED_TO_USER,
      this.stateOneTaskAssignedToUser
    );
    this.stateTaskAssignedToUser.addTransition(
      EventStartStates.TASK_UNASSIGNED,
      this.stateTaskUnassigned
    );
    this.stateTaskAssignedToUser.addTransition(
      EventStartStates.MULTIPLE_TASKS_ASSIGNED_TO_USER,
      this.stateMultipleTasksAssignedToUser
    );
    this.stateTaskAssignedToUser.addTransition(
      EventStartStates.FINAL,
      this.stateFinal
    );
  }

  public addTransitionsForStateOneTaskAssignedToUser(): void {
    this.stateOneTaskAssignedToUser.addTransition(
      EventStartStates.FINAL,
      this.stateFinal
    );
  }

  public addTransitionsForStateMultipleTasksAssignedToUser(): void {
    this.stateMultipleTasksAssignedToUser.addTransition(
      EventStartStates.FINAL,
      this.stateFinal
    );
  }
}
