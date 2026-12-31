import { provideHttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, importProvidersFrom } from '@angular/core';
import { FormArray, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { TaskService, type TaskNameModel, type WorkType } from '@hmcts/rpx-xui-core-lib/ui/task-data';
import { SearchWorkTypeModule } from '@hmcts/rpx-xui-core-lib/ui/search-work-type';

@Component({
  selector: 'core-common-task-contracts-host',
  imports: [CommonModule, ReactiveFormsModule, SearchWorkTypeModule],
  template: `<main>
    <h1>Common task contracts</h1>
    <button type="button" (click)="loadTaskNames()">Load task names</button>
    <button type="button" (click)="clearTaskCache()">Clear task-name cache</button>
    <output data-testid="task-names-state">{{ taskNamesState }}</output>
    <output data-testid="task-names-error-status">{{ taskNamesErrorStatus }}</output>
    <output data-testid="task-names">{{ taskNames }}</output>
    <exui-search-work-type [form]="workForm" [field]="workField" [singleMode]="true"
      (workTypeSelected)="selectedWorkType = $event"></exui-search-work-type>
    <output data-testid="direct-work-type-selection">{{ selectedWorkType | json }}</output>
  </main>`,
})
class CommonTaskContractsGallery {
  taskNamesState = 'idle';
  taskNamesErrorStatus = '';
  taskNames = '';
  selectedWorkType: WorkType | undefined;
  readonly workForm = new FormGroup({ workTypes: new FormArray([]) });
  readonly workField = { name: 'workTypes', options: [], minSelected: 0, maxSelected: 2, type: 'find-work-type' as const };

  constructor(private readonly taskService: TaskService, private readonly sessionStorage: SessionStorageService,
    private readonly changeDetectorRef: ChangeDetectorRef) {}

  loadTaskNames(): void {
    this.taskNamesState = 'loading';
    this.taskNamesErrorStatus = '';
    this.taskService.getTaskName('IA').subscribe({
      next: (records: TaskNameModel[]) => {
        this.taskNames = records.map(record => record.taskName).join(', ');
        this.taskNamesState = 'ready';
        this.changeDetectorRef.markForCheck();
      },
      error: (error: { status?: number }) => {
        this.taskNamesErrorStatus = String(error.status ?? 'unknown');
        this.taskNamesState = 'error';
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  clearTaskCache(): void {
    this.sessionStorage.removeItem('IA-taskNames');
  }
}

export function startCommonTaskContractsGallery() {
  return bootstrapApplication(CommonTaskContractsGallery, {
    providers: [
      provideHttpClient(),
      SessionStorageService,
      TaskService,
      importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false })),
    ],
  });
}
