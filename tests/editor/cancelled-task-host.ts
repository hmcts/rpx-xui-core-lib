import { CommonModule } from '@angular/common';
import { Component, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, RouterModule } from '@angular/router';
import type { EventCompletionStateMachineContext } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/domain/event-completion-state-machine-context.model';
import { CaseEventCompletionTaskCancelledComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-event-completion/components/case-event-completion-task-cancelled/case-event-completion-task-cancelled.component';

let rootFixture: ComponentFixture<CancelledTaskRootComponent>;
let removedItems: string[] = [];

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslatePipe implements PipeTransform {
  transform(value: string): string { return value; }
}

@Component({
  selector: 'test-cancelled-task',
  template: `<app-case-event-completion-task-cancelled
    [context]="context"
    (notifyEventCompletionCancelled)="canContinue = $event">
  </app-case-event-completion-task-cancelled>
  <output data-testid="continue-result">{{canContinue}}</output>`,
  standalone: false
})
class CancelledTaskComponent {
  context = {
    caseId: 'case-1',
    task: { jurisdiction: 'DIVORCE', case_type_id: 'FinancialRemedy' },
    sessionStorageService: { removeItem: (key: string): void => { removedItems.push(key); } }
  } as unknown as EventCompletionStateMachineContext;
  canContinue: boolean | undefined;
}

@Component({ selector: 'test-cancelled-task-root', template: '<router-outlet></router-outlet>', standalone: false })
class CancelledTaskRootComponent {}

export async function createCancelledEventCompletionHost(): Promise<void> {
  TestBed.resetTestingModule();
  removedItems = [];
  if (!document.querySelector('base')) {
    const base = document.createElement('base');
    base.href = '/';
    document.head.prepend(base);
  }
  await TestBed.configureTestingModule({
    imports: [CommonModule, RouterModule.forRoot([
      { path: 'cases/case-details/DIVORCE/FinancialRemedy/case-1/event-completion', component: CancelledTaskComponent }
    ])],
    declarations: [CancelledTaskRootComponent, CancelledTaskComponent, CaseEventCompletionTaskCancelledComponent, TranslatePipe]
  }).compileComponents();

  rootFixture = TestBed.createComponent(CancelledTaskRootComponent);
  document.body.appendChild(rootFixture.nativeElement);
  rootFixture.detectChanges();
  await TestBed.inject(Router).navigateByUrl('/cases/case-details/DIVORCE/FinancialRemedy/case-1/event-completion');
  rootFixture.detectChanges();
  await rootFixture.whenStable();
  rootFixture.detectChanges();
}

export function readCancelledEventCompletionState() {
  return {
    canContinue: rootFixture.nativeElement.querySelector('[data-testid="continue-result"]')?.textContent?.trim(),
    removedItems: [...removedItems]
  };
}
