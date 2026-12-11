import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterModule } from '@angular/router';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseworkerService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-worker.service';
import { JudicialworkerService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/judicial-worker.service';
import { describe, expect, it, vi } from 'vitest';
import { Subject, of } from 'rxjs';
import { CaseEventCompletionTaskReassignedComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-event-completion/components/case-event-completion-task-reassigned/case-event-completion-task-reassigned.component';
import { CaseEditComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit/case-edit.component';

export const registered = true;

describe('Case event task reassignment', () => {
  const makeComponent = () => {
    const context = { caseId: 'case-1', reassignedTask: {
      assignee: 'user-1', jurisdiction: 'DIVORCE', case_type_id: 'FinancialRemedy'
    } };
    const sessionStorageService = { getItem: vi.fn(), setItem: vi.fn() };
    const caseworkerStream = new Subject<unknown>();
    const caseworkerService = { getUserByIdamId: vi.fn(() => caseworkerStream) };
    const judicialworkerStream = new Subject<unknown>();
    const judicialworkerService = { getJudicialworkers: vi.fn(() => judicialworkerStream) };
    const component = new CaseEventCompletionTaskReassignedComponent(
      sessionStorageService as never, judicialworkerService as never, caseworkerService as never
    );
    component.context = context as never;
    return { component, sessionStorageService, caseworkerService, judicialworkerService, caseworkerStream, judicialworkerStream };
  };

  it.each(['staff-error', 'judicial-error', 'both-error', 'no-caseworker'])('renders a usable reassignment panel after %s', async failure => {
    const h = makeComponent();
    h.sessionStorageService.getItem.mockReturnValue(JSON.stringify({ client_context: { user_task: { task_data: { id: 'task-1' } } } }));
    await TestBed.configureTestingModule({
      imports: [CommonModule, RouterModule, RpxTranslationPipeModule],
      declarations: [CaseEventCompletionTaskReassignedComponent],
      providers: [provideRouter([]),
        { provide: SessionStorageService, useValue: h.sessionStorageService },
        { provide: CaseworkerService, useValue: h.caseworkerService },
        { provide: JudicialworkerService, useValue: h.judicialworkerService },
        { provide: RpxTranslationService, useValue: { language$: of('en'), getTranslation$: (value: string) => of(value) } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(CaseEventCompletionTaskReassignedComponent);
    fixture.componentRef.setInput('context', h.component.context);
    fixture.detectChanges();
    if (failure === 'judicial-error' || failure === 'no-caseworker') h.caseworkerStream.next(null);
    else h.caseworkerStream.error(new Error('Synthetic staff lookup failure'));
    if (failure === 'staff-error' || failure === 'no-caseworker') h.judicialworkerStream.next([{ sidam_id: 'user-1', full_name: 'Judge Example' }]);
    else h.judicialworkerStream.error(new Error('Synthetic judicial lookup failure'));
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="alert"]')).not.toBeNull();
    expect(root.querySelector('.govuk-heading-m')?.textContent?.trim()).toBe('Task reassigned');
    expect(root.textContent).toContain(failure === 'staff-error' || failure === 'no-caseworker' ? 'Judge Example' : 'another user');
    if (failure === 'staff-error') {
      expect(h.caseworkerService.getUserByIdamId).toHaveBeenCalledExactlyOnceWith('user-1');
      expect(h.judicialworkerService.getJudicialworkers).toHaveBeenCalledExactlyOnceWith(['user-1'], 'DIVORCE');
    }
    let preventedByComponent = false;
    root.addEventListener('click', event => {
      preventedByComponent = event.defaultPrevented;
      event.preventDefault(); // Keep an unfixed anchor from navigating the test browser.
    }, { once: true });
    root.querySelector<HTMLAnchorElement>('.govuk-error-summary a')!.click();
    expect(preventedByComponent).toBe(true);
    expect(document.activeElement).toBe(root.querySelector('.govuk-heading-m'));
    const emitted = vi.fn();
    fixture.componentInstance.notifyEventCompletionReassigned.subscribe(emitted);
    root.querySelector<HTMLButtonElement>('button')!.click();
    expect(emitted).toHaveBeenCalledExactlyOnceWith(true);
    expect(h.sessionStorageService.setItem).toHaveBeenCalledExactlyOnceWith('assignNeeded', 'true - override');
    fixture.destroy();
    expect(h.caseworkerStream.observed).toBe(false);
    expect(h.judicialworkerStream.observed).toBe(false);
  });

  it('uses caseworker identity first, reassigns a valid task and releases the lookup on destroy', () => {
    const h = makeComponent();
    h.sessionStorageService.getItem.mockReturnValue(JSON.stringify({ client_context: { user_task: { task_data: { id: 'task-1' } } } }));
    const emitted = vi.fn();
    h.component.notifyEventCompletionReassigned.subscribe(emitted);

    h.component.ngOnInit();
    h.caseworkerStream.next({ firstName: 'Ada', lastName: 'Lovelace' });
    expect(h.component.assignedUserName).toBe('Ada Lovelace');
    expect(h.judicialworkerService.getJudicialworkers).not.toHaveBeenCalled();

    h.component.onContinue();
    expect(h.sessionStorageService.getItem).toHaveBeenCalledWith(CaseEditComponent.CLIENT_CONTEXT);
    expect(h.sessionStorageService.setItem).toHaveBeenCalledWith('assignNeeded', 'true - override');
    expect(emitted).toHaveBeenCalledWith(true);

    h.component.ngOnDestroy();
    expect(h.caseworkerStream.observed).toBe(false);
  });

  it('falls back to the matching judicial user when no caseworker is found', () => {
    const h = makeComponent();
    h.component.ngOnInit();
    h.caseworkerStream.next(null);
    expect(h.judicialworkerService.getJudicialworkers).toHaveBeenCalledWith(['user-1'], 'DIVORCE');
    h.judicialworkerStream.next([{ sidam_id: 'user-1', full_name: 'Judge Example' }]);
    expect(h.component.assignedUserName).toBe('Judge Example');

    h.component.ngOnDestroy();
    expect(h.caseworkerStream.observed).toBe(false);
    expect(h.judicialworkerStream.observed).toBe(false);
  });

  it('unsubscribes both lookup streams on destroy', () => {
    const h = makeComponent();
    h.component.ngOnInit();
    h.caseworkerStream.next(null);
    expect(h.caseworkerStream.observed).toBe(true);
    expect(h.judicialworkerStream.observed).toBe(true);

    h.component.ngOnDestroy();
    expect(h.caseworkerStream.observed).toBe(false);
    expect(h.judicialworkerStream.observed).toBe(false);
  });

  it('uses the safe other-user fallback and cannot continue without a task', () => {
    const h = makeComponent();
    h.sessionStorageService.getItem.mockReturnValue('{bad json');
    const emitted = vi.fn();
    h.component.notifyEventCompletionReassigned.subscribe(emitted);
    h.component.ngOnInit();
    h.caseworkerStream.next(null);
    h.judicialworkerStream.next([]);
    expect(h.component.assignedUserName).toBe('another user');

    h.component.onContinue();
    expect(emitted).toHaveBeenCalledWith(false);
    expect(h.sessionStorageService.setItem).not.toHaveBeenCalled();
  });

  it('uses the other-user fallback when the judicial lookup has no response', () => {
    const h = makeComponent();
    h.component.ngOnInit();
    h.caseworkerStream.next(null);
    h.judicialworkerStream.next(null);
    expect(h.component.assignedUserName).toBe('another user');
  });
});
