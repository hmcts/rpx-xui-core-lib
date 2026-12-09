import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, EventEmitter, Input, Output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Observable, Subject, of, throwError } from 'rxjs';
import { AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { CaseEventData, CaseEventTrigger } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseCreateComponent, DraftService, EventTriggerService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import type { Draft } from '@hmcts/rpx-xui-core-lib/case/models';

const CREATE_PAYLOAD = (): CaseEventData => ({
  data: { PersonLastName: 'Khaleesi' },
  event: { id: null, summary: 'Some summary', description: 'Some description' },
  event_token: 'test-token',
  ignore_warning: false
});

@Component({
  selector: 'ccd-case-edit',
  standalone: false,
  template: `
    <section data-testid="case-edit-child">
      <output data-testid="case-edit-trigger-id">{{ eventTrigger?.id }}</output>
      <button type="button" (click)="createCase()">Create case</button>
      <button type="button" (click)="validateCase()">Validate case</button>
      <button type="button" (click)="saveCaseDraft()">Save draft</button>
      <button type="button" (click)="cancelled.emit({ id: 'cancelled' })">Cancel case</button>
      <button type="button" (click)="submitted.emit({ id: 'submitted' })">Submit case</button>
    </section>
  `
})
class CaseEditProbeComponent {
  @Input() eventTrigger!: CaseEventTrigger;
  @Input() submit!: (data: CaseEventData) => Observable<object>;
  @Input() validate!: (data: CaseEventData, pageId: string) => Observable<object>;
  @Input() saveDraft?: (data: CaseEventData) => Observable<Draft>;
  @Output() cancelled = new EventEmitter<unknown>();
  @Output() submitted = new EventEmitter<unknown>();

  createCase(): void { this.submit(CREATE_PAYLOAD()).subscribe(); }
  validateCase(): void { this.validate(CREATE_PAYLOAD(), 'pageId').subscribe(); }
  saveCaseDraft(): void { this.saveDraft?.(CREATE_PAYLOAD()).subscribe(); }
}

@Component({
  selector: 'test-case-create-host',
  standalone: false,
  template: `<ccd-case-create jurisdiction="PROBATE" caseType="ComplexTestType" event="TEST_TRIGGER"
    (cancelled)="cancelled.push($event)" (submitted)="submitted.push($event)"></ccd-case-create>`
})
class CaseCreateTestHost {
  readonly cancelled: unknown[] = [];
  readonly submitted: unknown[] = [];
}

interface RecordedCall {
  caseType: string;
  data: CaseEventData;
  hasDraftId?: boolean;
  draftId?: string | null;
  draftIdWasUndefined?: boolean;
  pageId?: string;
}

interface CaseCreateState {
  getEventTriggerCalls: unknown[][];
  announcedTriggers: CaseEventTrigger[];
  alerts: unknown[];
  createCalls: RecordedCall[];
  validateCalls: RecordedCall[];
  draftCalls: RecordedCall[];
  trigger: CaseEventTrigger;
}

let fixture: ComponentFixture<CaseCreateTestHost>;
let pendingTrigger: Subject<CaseEventTrigger> | undefined;
let state: CaseCreateState;

function eventTrigger(draftId: string | undefined): CaseEventTrigger {
  return { id: 'TEST_TRIGGER', case_id: draftId, can_save_draft: true } as CaseEventTrigger;
}

function snapshot(data: CaseEventData): CaseEventData {
  return structuredClone(data);
}

export async function createCaseCreateHost(mode: 'pending' | 'existing' | 'failure'): Promise<void> {
  TestBed.resetTestingModule();
  document.body.replaceChildren();
  pendingTrigger = undefined;
  const trigger = eventTrigger(mode === 'existing' ? 'DRAFT12345' : undefined);
  state = {
    getEventTriggerCalls: [], announcedTriggers: [], alerts: [],
    createCalls: [], validateCalls: [], draftCalls: [], trigger
  };

  const casesService = {
    getEventTrigger: (caseType: string, eventId: string): Observable<CaseEventTrigger> => {
      state.getEventTriggerCalls.push([caseType, eventId]);
      if (mode === 'failure') return throwError(() => ({ message: 'ERROR!' }));
      if (mode === 'pending') {
        pendingTrigger = new Subject<CaseEventTrigger>();
        return pendingTrigger.asObservable();
      }
      return of(trigger);
    },
    createCase: (caseType: string, data: CaseEventData): Observable<object> => {
      state.createCalls.push({
        caseType, data: snapshot(data), hasDraftId: Object.hasOwn(data, 'draft_id'), draftId: data.draft_id ?? null
      });
      return of({ id: 'created-case' });
    },
    validateCase: (caseType: string, data: CaseEventData, pageId: string): Observable<object> => {
      state.validateCalls.push({ caseType, data: snapshot(data), pageId });
      return of({ valid: true });
    }
  };
  const draftService = {
    createOrUpdateDraft: (caseType: string, draftId: string | undefined, data: CaseEventData): Observable<Draft> => {
      state.draftCalls.push({
        caseType, draftId: draftId ?? null, draftIdWasUndefined: draftId === undefined, data: snapshot(data)
      });
      return of({ id: draftId ?? 'new-draft' } as Draft);
    }
  };

  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [CaseCreateComponent, CaseCreateTestHost, CaseEditProbeComponent],
    providers: [
      { provide: CasesService, useValue: casesService },
      { provide: DraftService, useValue: draftService },
      { provide: AlertService, useValue: { error: (alert: unknown) => state.alerts.push(alert) } },
      { provide: EventTriggerService, useValue: { announceEventTrigger: (value: CaseEventTrigger) => state.announcedTriggers.push(value) } }
    ]
  }).compileComponents();

  fixture = TestBed.createComponent(CaseCreateTestHost);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  if (mode !== 'pending') {
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges(false);
    fixture.debugElement.query(By.directive(CaseCreateComponent)).injector.get(ChangeDetectorRef).detectChanges();
  }
}

export async function resolveCaseCreateTrigger(): Promise<void> {
  pendingTrigger?.next(state.trigger);
  pendingTrigger?.complete();
  await Promise.resolve();
  await Promise.resolve();
  fixture.detectChanges(false);
  fixture.debugElement.query(By.directive(CaseCreateComponent)).injector.get(ChangeDetectorRef).detectChanges();
}

export function readCaseCreateState(): CaseCreateState & { cancelled: unknown[]; submitted: unknown[] } {
  return {
    ...state,
    announcedTriggers: state.announcedTriggers.map(value => ({
      id: value.id, case_id: value.case_id ?? null, can_save_draft: value.can_save_draft
    }) as CaseEventTrigger),
    cancelled: fixture.componentInstance.cancelled,
    submitted: fixture.componentInstance.submitted
  };
}
