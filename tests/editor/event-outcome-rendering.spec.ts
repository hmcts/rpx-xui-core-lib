import { CommonModule } from '@angular/common';
import { Pipe, PipeTransform, Provider, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { CaseworkerService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JudicialworkerService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/judicial-worker.service';
import { TaskAssignedComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/components/task-assigned/task-assigned.component';
import { TaskCancelledComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/components/task-cancelled/task-cancelled.component';
import { TaskConflictComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/components/task-conflict/task-conflict.component';
import { TaskUnassignedComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/components/task-unassigned/task-unassigned.component';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: string): string { return value; }
}

const caseDetails = { case_id: 'case-1', case_type: { id: 'Civil', jurisdiction: { id: 'IA' } } };

async function configure(declarations: Type<unknown>[], providers: Provider[] = []): Promise<void> {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [CommonModule, RouterTestingModule],
    declarations: [...declarations, TranslateStub],
    providers
  }).compileComponents();
}

function heading(fixture: ComponentFixture<unknown>): string {
  return (fixture.nativeElement as HTMLElement).querySelector('.govuk-heading-m')?.textContent?.trim() ?? '';
}

describe('Event-start outcome rendering', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renders cancelled-task guidance with the selected case return link', async () => {
    await configure([TaskCancelledComponent]);
    const fixture = TestBed.createComponent(TaskCancelledComponent);
    fixture.componentInstance.caseId = caseDetails.case_id;
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(heading(fixture)).toBe('Task cancelled/marked as done');
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Task cancelled/marked as done');
    expect(root.textContent).toContain('This task has been cancelled or marked as done.');
    expect(root.querySelector<HTMLAnchorElement>('.govuk-button--secondary')?.getAttribute('href'))
      .toBe('/cases/case-details/case-1/tasks');
  });

  it('renders task-conflict guidance with the selected case return link', async () => {
    await configure([TaskConflictComponent]);
    const fixture = TestBed.createComponent(TaskConflictComponent);
    fixture.componentInstance.caseId = caseDetails.case_id;
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(heading(fixture)).toBe('Task conflict');
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Task conflict');
    expect(root.textContent).toContain('This task cannot be completed due to conflict with another task or tasks for this case.');
    expect(root.querySelector<HTMLAnchorElement>('a[href*="/tasks"]')?.getAttribute('href'))
      .toBe('/cases/case-details/case-1/tasks');
  });

  it('renders an unassigned-task outcome and returns to the case tasks tab', async () => {
    await configure([TaskUnassignedComponent], [{
      provide: ActivatedRoute,
      useValue: { snapshot: { data: { case: caseDetails } } }
    }]);
    const fixture = TestBed.createComponent(TaskUnassignedComponent);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(heading(fixture)).toBe('Task assignment required');
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Task assignment required');
    expect(root.textContent).toContain('You must assign one of the available tasks from the task tab to continue with your work.');
    expect(root.querySelector<HTMLAnchorElement>('a[href*="/tasks"]')?.getAttribute('href'))
      .toBe('/cases/case-details/IA/Civil/case-1/tasks');
  });

  it('renders the other-user assignment after caseworker and judicial lookups', async () => {
    const route = {
      snapshot: {
        data: { case: caseDetails },
        queryParams: { assignee: 'judge-1', jurisdiction: 'IA', case_type_id: 'Civil' }
      }
    };
    const caseworkerService = { getUserByIdamId: vi.fn(() => of(null)) };
    const judicialworkerService = {
      getJudicialworkers: vi.fn(() => of([{ sidam_id: 'judge-1', full_name: 'Test Judicialworker' }]))
    };
    await configure([TaskAssignedComponent], [
      { provide: ActivatedRoute, useValue: route },
      { provide: CaseworkerService, useValue: caseworkerService },
      { provide: JudicialworkerService, useValue: judicialworkerService }
    ]);
    const fixture = TestBed.createComponent(TaskAssignedComponent);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(heading(fixture)).toBe('Task assignment required');
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Task assignment required');
    expect(root.textContent).toContain('This task is assigned to Test Judicialworker. You must assign it to yourself to continue.');
    expect(root.querySelector<HTMLAnchorElement>('a[href*="/tasks"]')?.getAttribute('href'))
      .toBe('/cases/case-details/IA/Civil/case-1/tasks');
    expect(caseworkerService.getUserByIdamId).toHaveBeenCalledExactlyOnceWith('judge-1');
    expect(judicialworkerService.getJudicialworkers).toHaveBeenCalledExactlyOnceWith(['judge-1'], 'IA');
  });
});
