import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { CaseProgressComponent, EventTriggerService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { CaseView } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { Observable, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

export const registered = true;

@Component({ selector: 'ccd-case-edit', standalone: false, template: '<div data-testid="case-editor"></div>' })
class CaseEditorStub {
  @Input() submit!: unknown;
  @Input() validate!: unknown;
  @Input() caseDetails!: unknown;
  @Input() eventTrigger!: unknown;
}

describe('Case progress sequential startup outcomes', () => {
  let fixture: ComponentFixture<CaseProgressComponent> | undefined;

  async function mount(
    getCaseViewV2: () => Observable<CaseView>,
    getEventTrigger: (...args: unknown[]) => Observable<unknown>,
    error: ReturnType<typeof vi.fn>,
    announceEventTrigger: ReturnType<typeof vi.fn>
  ) {
    await TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [CaseProgressComponent, CaseEditorStub],
      providers: [
        { provide: CasesService, useValue: { getCaseViewV2, getEventTrigger } },
        { provide: AlertService, useValue: { error } },
        { provide: EventTriggerService, useValue: { announceEventTrigger } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CaseProgressComponent);
    fixture.componentInstance.case = 'CASE-1';
    fixture.componentInstance.event = 'submit';
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  it('does not request or announce an event trigger when case details fail to load', async () => {
    const caseDetails = new Subject<CaseView>();
    const failure = { message: 'Case details unavailable' };
    const getCaseViewV2 = vi.fn(() => caseDetails.asObservable());
    const getEventTrigger = vi.fn(() => new Subject<unknown>());
    const error = vi.fn();
    const announceEventTrigger = vi.fn();
    const current = await mount(getCaseViewV2, getEventTrigger, error, announceEventTrigger);

    expect(current.nativeElement.querySelector('[data-testid="case-editor"]')).toBeNull();
    expect(getEventTrigger).not.toHaveBeenCalled();
    caseDetails.error(failure);
    await vi.waitFor(() => expect(error).toHaveBeenCalledExactlyOnceWith({ phrase: 'Case details unavailable' }));
    current.detectChanges();

    expect(getCaseViewV2).toHaveBeenCalledExactlyOnceWith('CASE-1');
    expect(getEventTrigger).not.toHaveBeenCalled();
    expect(announceEventTrigger).not.toHaveBeenCalled();
    expect(current.componentInstance.isDataLoaded()).toBe(false);
    expect(current.nativeElement.querySelector('[data-testid="case-editor"]')).toBeNull();
  });

  it('keeps the editor unavailable and trigger unannounced when event lookup fails after case load', async () => {
    const caseDetails = new Subject<CaseView>();
    const eventTrigger = new Subject<unknown>();
    const loadedCase = { case_id: 'CASE-1', case_type: { id: 'asylum' } } as CaseView;
    const failure = { message: 'Event trigger unavailable' };
    const getCaseViewV2 = vi.fn(() => caseDetails.asObservable());
    const getEventTrigger = vi.fn(() => eventTrigger.asObservable());
    const error = vi.fn();
    const announceEventTrigger = vi.fn();
    const current = await mount(getCaseViewV2, getEventTrigger, error, announceEventTrigger);

    caseDetails.next(loadedCase);
    caseDetails.complete();
    await vi.waitFor(() => expect(getEventTrigger).toHaveBeenCalledExactlyOnceWith(undefined, 'submit', 'CASE-1'));
    current.changeDetectorRef.markForCheck();
    await current.whenStable();
    current.detectChanges();
    expect(current.componentInstance.isDataLoaded()).toBe(false);
    expect(current.nativeElement.querySelector('[data-testid="case-editor"]')).toBeNull();
    expect(announceEventTrigger).not.toHaveBeenCalled();

    eventTrigger.error(failure);
    await vi.waitFor(() => expect(error).toHaveBeenCalledExactlyOnceWith({ phrase: 'Event trigger unavailable' }));
    current.detectChanges();

    expect(current.componentInstance.caseDetails).toBe(loadedCase);
    expect(current.componentInstance.eventTrigger).toBeUndefined();
    expect(current.componentInstance.isDataLoaded()).toBe(false);
    expect(current.nativeElement.querySelector('[data-testid="case-editor"]')).toBeNull();
    expect(announceEventTrigger).not.toHaveBeenCalled();
  });

  it('renders and announces the event editor only after both sequential startup requests succeed', async () => {
    const caseDetails = new Subject<CaseView>();
    const eventTrigger = new Subject<unknown>();
    const loadedCase = { case_id: 'CASE-1', case_type: { id: 'asylum' } } as CaseView;
    const loadedTrigger = { id: 'submit', can_save_draft: true };
    const getCaseViewV2 = vi.fn(() => caseDetails.asObservable());
    const getEventTrigger = vi.fn(() => eventTrigger.asObservable());
    const error = vi.fn();
    const announceEventTrigger = vi.fn();
    const current = await mount(getCaseViewV2, getEventTrigger, error, announceEventTrigger);

    caseDetails.next(loadedCase);
    caseDetails.complete();
    await vi.waitFor(() => expect(getEventTrigger).toHaveBeenCalledExactlyOnceWith(undefined, 'submit', 'CASE-1'));
    current.detectChanges();
    expect(current.nativeElement.querySelector('[data-testid="case-editor"]')).toBeNull();

    eventTrigger.next(loadedTrigger);
    eventTrigger.complete();
    await vi.waitFor(() => expect(current.componentInstance.isDataLoaded()).toBe(true));
    current.changeDetectorRef.markForCheck();
    await current.whenStable();
    current.detectChanges();

    expect(current.nativeElement.querySelector('[data-testid="case-editor"]')).not.toBeNull();
    const editor = current.debugElement.query(By.directive(CaseEditorStub)).componentInstance as CaseEditorStub;
    expect(editor.caseDetails).toBe(loadedCase);
    expect(editor.eventTrigger).toBe(loadedTrigger);
    expect(announceEventTrigger).toHaveBeenCalledExactlyOnceWith(loadedTrigger);
  });
});
