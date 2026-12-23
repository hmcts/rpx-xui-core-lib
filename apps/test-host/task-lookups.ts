import { CommonModule } from '@angular/common';
import { Component, importProvidersFrom, ViewChild, type AfterViewInit } from '@angular/core';
import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { TaskService, type WorkType } from '@hmcts/rpx-xui-core-lib/ui/task-data';
import { FindTaskNameComponent, FindTaskNameModule } from '@hmcts/rpx-xui-core-lib/ui/find-task-name';
import { SearchWorkTypeModule } from '@hmcts/rpx-xui-core-lib/ui/search-work-type';
import { FindWorkTypeModule } from '@hmcts/rpx-xui-core-lib/ui/find-work-type';

const tasks: Subject<unknown[]>[] = [];
const workTypes: Subject<unknown[]>[] = [];
const workTypeTerms: string[] = [];
const taskServices: string[] = [];
declare global { interface Window { lookupHarness: { counts(): number[]; taskServices(): string[]; workTypeTerms(): string[]; taskOptions(): unknown[]; answerTask(index: number, label: string): void; answerTaskRecord(index: number): void; emptyTask(index: number): void; malformedTask(index: number): void; failTask(index: number): void; answerWork(index: number, label: string, key?: string): void; answerWorkChoices(index: number): void; emptyWork(index: number): void; failWork(index: number): void } } }
window.lookupHarness = {
  counts: () => [tasks.length, workTypes.length],
  taskServices: () => [...taskServices],
  workTypeTerms: () => [...workTypeTerms],
  taskOptions: () => [],
  answerTask: (index, label) => tasks[index].next([{ task_type: { task_type_name: label } }]),
  answerTaskRecord: index => tasks[index].next([
    { task_type: { task_type_id: 'review-hearing-bundle', task_type_name: 'Review Hearing bundle' } },
    { task_type: { task_type_id: 'create-order', task_type_name: 'Create order' } }
  ]),
  emptyTask: index => tasks[index].next([]),
  malformedTask: index => tasks[index].next([{ taskId: 1, taskName: 'Flat' }]),
  failTask: index => tasks[index].error(new Error('synthetic lookup failure')),
  answerWork: (index, label, key = label) => workTypes[index].next([{ key, label }]),
  answerWorkChoices: index => workTypes[index].next([{ key: 'review', label: 'Review case' }, { key: 'create', label: 'Create task' }]),
  emptyWork: index => workTypes[index].next([]),
  failWork: index => workTypes[index].error(new Error('synthetic lookup failure'))
};
@Component({
  selector: 'core-task-lookups-host',
  imports: [CommonModule, FindTaskNameModule, SearchWorkTypeModule, FindWorkTypeModule],
  template: `<main><h1>Task and work lookups</h1>
    @if (showTask) { <xuilib-find-task-name [idValue]="retained ? 'retained' : ''" [disabled]="false" [services]="taskServices" [subTitle]="taskSubtitle" [findTaskNameGroup]="taskForm" (taskNameSelected)="selectTask($event)"></xuilib-find-task-name> }
    <button type="button" (click)="taskServices = 'B'">Change task service</button>
    <output data-testid="task-service">{{taskServices}}</output>
    @if (taskA11y) {
      <button type="button" (click)="taskForm.setErrors({error: 'Select a valid task name'})">Show task error</button>
      <button type="button" (click)="taskForm.setErrors(null)">Clear task error</button>
      <button type="button" (click)="requireTaskName()">Require task name</button>
      <button type="button" (click)="taskSubtitle = ''">Hide task hint</button>
      <button type="button" (click)="translations.language = 'cy'">Cymraeg</button>
    }
    @if (customWorkTitle && !taskA11y) { <button type="button" (click)="translations.language = 'cy'">Cymraeg</button> }
    @if (retained || remountMode) { <button type="button" (click)="showTask = !showTask">Toggle task component</button> }
    @if (parentMode) {
      <xuilib-find-work-type [form]="workForm" [fields]="fields" [field]="field" [services]="services" [workTypeTitle]="workTypeTitle"
        [formSubmissionEvent$]="submitEvent" [disabled]="workDisabled"
        [enableAddWorkTypeButton]="!singleWorkType"></xuilib-find-work-type>
      <button type="button" (click)="workDisabled = !workDisabled">Toggle work disabled</button>
      <button type="button" (click)="submitEvent.next()">Submit work form</button>
      <pre data-testid="work-form">{{ workForm.value | json }}</pre>
    } @else {
      @if (externalWorkLabel) { <label for="inputWorkTypeSearch">External custom label</label> }
      <exui-search-work-type [form]="workForm" [field]="field" [disabled]="false" [showLabel]="!externalWorkLabel" (workTypeSelected)="selectedWorkType=$event"></exui-search-work-type>
    }
    @if (duplicates) {
      <xuilib-find-task-name idValue="second" [findTaskNameGroup]="secondTaskForm"></xuilib-find-task-name>
      <button type="button" (click)="taskForm.setErrors({error: 'Select a valid task name'}); secondTaskForm.setErrors({error: 'Select a valid task name'})">Show duplicate task errors</button>
      <exui-search-work-type [form]="workForm" [field]="field"></exui-search-work-type>
    }
    <p data-testid="task-selected">{{ taskSelected }}</p>
    <output data-testid="task-selected-record">{{ taskSelectedRecord }}</output>
    <output data-testid="selected-work-type">{{ selectedWorkType | json }}</output>
  </main>`
})
class TaskLookupsGallery implements AfterViewInit {
  @ViewChild(FindTaskNameComponent) taskPicker?: FindTaskNameComponent;
  readonly taskForm: FormGroup = new FormGroup({});
  readonly secondTaskForm = new FormGroup({});
  readonly retained = new URLSearchParams(window.location.search).has('retained');
  readonly remountMode = new URLSearchParams(window.location.search).has('remount');
  readonly parentMode = new URLSearchParams(window.location.search).has('parent');
  readonly singleWorkType = this.parentMode && new URLSearchParams(window.location.search).has('single-work-type');
  readonly duplicates = new URLSearchParams(window.location.search).has('duplicates');
  readonly taskA11y = new URLSearchParams(window.location.search).has('taskA11y');
  readonly customWorkTitle = new URLSearchParams(window.location.search).has('customWorkTitle');
  readonly externalWorkLabel = new URLSearchParams(window.location.search).has('externalWorkLabel');
  readonly workTypeTitle = this.customWorkTitle ? 'Synthetic work type title' : 'Search for a work type by name';
  readonly workForm = new FormGroup({ workTypes: new FormArray([]) });
  readonly submitEvent = new Subject<void>();
  readonly services = ['ia'];
  readonly fields = [{ name: 'services', options: [{ key: 'ia', label: 'IA' }], minSelected: 0, maxSelected: 1, type: 'checkbox' as const }];
  readonly field = { name: 'workTypes', options: [], minSelected: 0, maxSelected: this.singleWorkType ? 1 : 2, type: 'find-work-type' as const, findLocationField: 'services', servicesField: new URLSearchParams(window.location.search).has('cached') ? 'services' : undefined };
  taskServices = 'IA';
  taskSubtitle = 'Type the name of the task name and select them.';
  workDisabled = new URLSearchParams(window.location.search).has('disabled');
  showTask = true;
  taskSelected = '';
  taskSelectedRecord = '';
  selectedWorkType?: WorkType;
  constructor(public translations: RpxTranslationService) { if (this.retained) this.taskForm.addControl('findTaskNameControl', new FormControl('Retained', Validators.required)); }
  requireTaskName() {
    const control = this.taskForm.get('findTaskNameControl');
    control?.setValidators(Validators.required);
    control?.updateValueAndValidity();
  }
  ngAfterViewInit() { window.lookupHarness.taskOptions = () => this.taskPicker?.filteredOptions ?? []; }
  selectTask(value: { task_type?: { task_type_name: string } } | string) {
    this.taskSelected = typeof value === 'string' ? value : value?.task_type?.task_type_name ?? '';
    this.taskSelectedRecord = JSON.stringify(value);
  }
}
export function startTaskLookupsGallery() {
  const taskServiceProviders = new URLSearchParams(window.location.search).has('http')
    ? []
    : [{ provide: TaskService, useValue: {
      getTaskName(service: string) { taskServices.push(service); const subject = new Subject<unknown[]>(); tasks.push(subject); return subject; },
      getTaskNameUncached() { const subject = new Subject<unknown[]>(); tasks.push(subject); return subject; },
      searchWorkTypes(term: string) { workTypeTerms.push(term); const subject = new Subject<unknown[]>(); workTypes.push(subject); return subject; }
    } }];
  return bootstrapApplication(TaskLookupsGallery, { providers: [
    importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false })),
    ...taskServiceProviders
  ] });
}
