import { Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseEditComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit/case-edit.component';
import type { EventCompletionStateMachineContext } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/domain/event-completion-state-machine-context.model';
import { CaseEventCompletionTaskCancelledComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-event-completion/components/case-event-completion-task-cancelled/case-event-completion-task-cancelled.component';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

describe('Case event task cancellation', () => {
  afterEach(() => TestBed.resetTestingModule());

async function render(taskStatusUnavailable = false) {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [CaseEventCompletionTaskCancelledComponent, TranslateStub]
    }).compileComponents();

    const fixture: ComponentFixture<CaseEventCompletionTaskCancelledComponent> =
      TestBed.createComponent(CaseEventCompletionTaskCancelledComponent);
    const sessionStorageService = { removeItem: vi.fn() };
    fixture.componentInstance.context = {
      caseId: 'case-1',
      task: { jurisdiction: 'DIVORCE', case_type_id: 'FinancialRemedy' },
      sessionStorageService,
      taskStatusUnavailable
    } as unknown as EventCompletionStateMachineContext;
    fixture.detectChanges();
    return { fixture, sessionStorageService };
  }

  it('displays the cancelled-task guidance and returns Cancel to its task route', async () => {
    const { fixture } = await render();
    const root = fixture.nativeElement as HTMLElement;

    let preventedByComponent = false;
    root.addEventListener('click', event => {
      preventedByComponent = event.defaultPrevented;
      event.preventDefault(); // Keep an unfixed anchor from navigating the test browser.
    }, { once: true });
    root.querySelector<HTMLAnchorElement>('.govuk-error-summary a')!.click();
    expect(preventedByComponent).toBe(true);
    expect(document.activeElement).toBe(root.querySelector('.govuk-heading-m'));

    expect(root.querySelector('.govuk-heading-m')?.textContent?.trim()).toBe('Task cancelled/marked as done');
    expect(root.querySelector('.govuk-error-summary__title')?.textContent?.trim()).toBe('There is a problem');
    expect(root.textContent).toContain('This task has been cancelled or marked as done.');
    expect(root.querySelector<HTMLAnchorElement>('.govuk-button--secondary')?.getAttribute('href'))
      .toBe('/cases/case-details/DIVORCE/FinancialRemedy/case-1/tasks');
  });

  it('explains when task status is unknown and offers an explicit event-only continuation', async () => {
    const { fixture } = await render(true);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.govuk-heading-m')?.textContent?.trim()).toBe('Task information unavailable');
    expect(root.textContent).toContain('We could not confirm the task status.');
    expect(root.textContent).toContain('You can return to your tasks or continue this event without completing the task.');
    expect(root.querySelector<HTMLButtonElement>('.govuk-button')?.textContent?.trim()).toBe('Continue');
    expect(root.querySelector<HTMLAnchorElement>('.govuk-button--secondary')?.getAttribute('href'))
      .toBe('/cases/case-details/DIVORCE/FinancialRemedy/case-1/tasks');
  });

  it('clears stored completion context and emits successful continuation', async () => {
    const { fixture, sessionStorageService } = await render();
    const emitted: boolean[] = [];
    fixture.componentInstance.notifyEventCompletionCancelled.subscribe(value => emitted.push(value));

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.govuk-button')!.click();

    expect(sessionStorageService.removeItem).toHaveBeenCalledExactlyOnceWith(CaseEditComponent.CLIENT_CONTEXT);
    expect(emitted).toEqual([true]);
  });
});
