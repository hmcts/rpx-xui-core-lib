import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, Pipe } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import type { PipeTransform } from '@angular/core';
import { AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { CaseTimelineComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseNotifier, CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import type { CaseView, CaseViewEvent } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

export const registered = true;

@Component({ selector: 'ccd-event-log', standalone: false, template: `
  <ol data-testid="event-log">
    <li *ngFor="let item of events">
      <button type="button" [attr.data-event-id]="item.id" (click)="onCaseHistory.emit(item.id.toString())">
        {{ item.id }}: {{ item.summary }}
      </button>
    </li>
  </ol>
` })
class EventLogStub {
  @Input() events: CaseViewEvent[] = [];
  @Output() onCaseHistory = new EventEmitter<string>();

}

@Component({ selector: 'ccd-case-history', standalone: false, template: '<output data-testid="history-event">{{ event }}</output>' })
class CaseHistoryStub {
  @Input() event: string | undefined;
}

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: string): string { return value; }
}

function root(fixture: ComponentFixture<CaseTimelineComponent>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

async function mountTimeline(response: Subject<CaseView>, error = vi.fn()) {
  const announceCase = vi.fn();
  const getCaseViewV2 = vi.fn(() => response.asObservable());
  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [CaseTimelineComponent, EventLogStub, CaseHistoryStub, TranslateStub],
    providers: [
      { provide: CasesService, useValue: { getCaseViewV2 } },
      { provide: CaseNotifier, useValue: { announceCase } },
      { provide: AlertService, useValue: { error } }
    ]
  }).compileComponents();

  const current = TestBed.createComponent(CaseTimelineComponent);
  current.componentInstance.case = 'CASE-1';
  current.detectChanges();
  return { current, announceCase, error, getCaseViewV2 };
}

describe('Case timeline rendered navigation contract', () => {
  let fixture: ComponentFixture<CaseTimelineComponent> | undefined;

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  it('opens the selected event details and returns to the same event timeline', async () => {
    const response = new Subject<CaseView>();
    const events: CaseViewEvent[] = [
      { id: 101, timestamp: '', summary: 'Application received', comment: '', event_id: 'created', event_name: 'Created',
        state_id: 'open', state_name: 'Open', user_id: 1, user_last_name: 'Smith', user_first_name: 'Alex',
        significant_item: { type: 'NON-DOCUMENT', description: '', url: '' } },
      { id: 202, timestamp: '', summary: 'Hearing listed', comment: '', event_id: 'hearing', event_name: 'Hearing',
        state_id: 'listed', state_name: 'Listed', user_id: 2, user_last_name: 'Jones', user_first_name: 'Sam',
        significant_item: { type: 'NON-DOCUMENT', description: '', url: '' } }
    ];
    const caseView = { case_id: 'CASE-1', events } as CaseView;
    const { current, announceCase, getCaseViewV2 } = await mountTimeline(response);
    fixture = current;
    expect(root(fixture).querySelector('[data-testid="event-log"]')).toBeNull();

    response.next(caseView);
    response.complete();
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    fixture.detectChanges();

    const eventLog = root(fixture).querySelector('[data-testid="event-log"]');
    expect(eventLog?.textContent).toContain('101: Application received');
    expect(eventLog?.textContent).toContain('202: Hearing listed');
    expect(announceCase).toHaveBeenCalledExactlyOnceWith(caseView);
    expect(getCaseViewV2).toHaveBeenCalledExactlyOnceWith('CASE-1');

    expect(fixture.debugElement.query(element => element.componentInstance instanceof EventLogStub)).not.toBeNull();
    root(fixture).querySelector<HTMLButtonElement>('[data-event-id="202"]')?.click();
    fixture.detectChanges();

    expect(root(fixture).querySelector('[data-testid="event-log"]')).toBeNull();
    expect(root(fixture).querySelector('[data-testid="history-event"]')?.textContent?.trim()).toBe('202');

    const backLink = root(fixture).querySelector<HTMLAnchorElement>('.govuk-back-link');
    expect(backLink?.textContent).toContain('Back to case timeline');
    backLink?.click();
    fixture.detectChanges();

    expect(root(fixture).querySelector('[data-testid="history-event"]')).toBeNull();
    expect(root(fixture).querySelector('[data-testid="event-log"]')?.textContent)
      .toContain('202: Hearing listed');
  });

  it('alerts on a failed case lookup and leaves both timeline views unrendered', async () => {
    const response = new Subject<CaseView>();
    const failure = { message: 'Case timeline unavailable' };
    const error = vi.fn();
    const { current, announceCase } = await mountTimeline(response, error);
    fixture = current;

    response.error(failure);
    await vi.waitFor(() => expect(error).toHaveBeenCalledExactlyOnceWith({ phrase: 'Case timeline unavailable' }));
    fixture.detectChanges();

    expect(fixture.componentInstance.events).toBeUndefined();
    expect(root(fixture).querySelector('[data-testid="event-log"]')).toBeNull();
    expect(root(fixture).querySelector('[data-testid="history-event"]')).toBeNull();
    expect(announceCase).not.toHaveBeenCalled();
  });
});
