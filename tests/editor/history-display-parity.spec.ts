import { formatDate } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import {
  CaseViewEvent,
  FormatTranslatorService,
  SessionStorageService
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CaseHistoryViewerFieldComponent,
  EventLogComponent,
  EventLogTableComponent,
  HistoryReadModule
} from '@hmcts/rpx-xui-core-lib/case/history-read';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';

export const registered = true;

const historyEvents: CaseViewEvent[] = [
  {
    id: 5,
    timestamp: '2026-12-01T10:00:00Z',
    summary: 'Case created',
    comment: 'Initial note',
    event_id: 'createCase',
    event_name: 'Create case',
    state_id: 'Open',
    state_name: 'Open',
    user_id: 1,
    user_last_name: 'smith',
    user_first_name: 'justin',
    significant_item: { type: 'DOCUMENT', description: 'Opened case document', url: '/documents/doc-1' }
  },
  {
    id: 4,
    timestamp: '2026-12-02T11:00:00Z',
    summary: 'Owner changed',
    comment: 'Assigned to the triage team',
    event_id: 'updateCase',
    event_name: 'Update case',
    state_id: 'CaseUpdated',
    state_name: 'Case Updated',
    user_id: 2,
    user_last_name: 'chan',
    user_first_name: 'phillip',
    significant_item: { type: 'NON-DOCUMENT', description: 'No linked document', url: '/ignored' }
  }
];

describe('Case history display migration contract', () => {
  let storedUserDetails = '{invalid-json';

  beforeEach(() => {
    storedUserDetails = '{invalid-json';
    TestBed.configureTestingModule({
      imports: [HistoryReadModule],
      providers: [
        provideRouter([]),
        FormatTranslatorService,
        { provide: SessionStorageService, useValue: { getItem: () => storedUserDetails } },
        { provide: RpxTranslationService, useValue: { getTranslation$: (text: string) => of(text) } }
      ]
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('renders the event list and updates the visible details after pointer and keyboard selection', () => {
    const fixture = TestBed.createComponent(CaseHistoryViewerFieldComponent);
    fixture.componentInstance.caseField = { value: historyEvents } as typeof fixture.componentInstance.caseField;
    fixture.detectChanges();
    const table = fixture.nativeElement.querySelector('table.EventLogTable') as HTMLTableElement;
    const headers = Array.from(table.querySelectorAll('thead th')).map(cell => cell.textContent?.trim());
    const rows = Array.from(table.querySelectorAll('tbody tr')) as HTMLTableRowElement[];
    const eventLog = fixture.debugElement.query(By.directive(EventLogComponent)).componentInstance as EventLogComponent;
    const eventLogTable = fixture.debugElement.query(By.directive(EventLogTableComponent)).componentInstance as EventLogTableComponent;
    const selectedEvents: CaseViewEvent[] = [];
    eventLogTable.onSelect.subscribe(event => selectedEvents.push(event));
    const select = vi.spyOn(eventLog, 'select');

    expect(headers).toEqual(['Event', 'Date', 'Author']);
    expect(rows).toHaveLength(2);
    expect(rows[0].classList.contains('EventLogTable-Selected')).toBe(true);
    expect(rows[1].classList.contains('EventLogTable-Selected')).toBe(false);
    expect(eventLog.selected).toBe(historyEvents[0]);
    expect(eventLog.onCaseHistory.observers).toHaveLength(0);
    expect(eventLogTable.onCaseHistory.observers).toHaveLength(0);

    const links = Array.from(table.querySelectorAll('a.event-link')) as HTMLAnchorElement[];
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/event/5/history', '/event/4/history']);
    expect(links[0].target).toBe('_blank');
    expect(links[0].getAttribute('aria-label')).toContain('Create case');
    expect(rows[0].querySelector('img.doc-img')).not.toBeNull();
    expect(rows[0].querySelector('.doc-tooltip')?.textContent?.trim()).toBe('Opened case document');
    expect(rows[0].querySelector('.doc-img')?.closest('a')?.getAttribute('href')).toBe('/documents/doc-1');
    expect(rows[1].querySelector('img.doc-img')).toBeNull();

    const secondDateCell = rows[1].querySelectorAll('td')[1] as HTMLTableCellElement;
    expect(secondDateCell.getAttribute('aria-label')).toBe(
      `date ${formatDate(historyEvents[1].timestamp, 'dd MMM yyyy hh:mm:ss a', 'en-GB')},\n        press enter key for event Update case details`
    );
    secondDateCell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(rows[1].classList.contains('EventLogTable-Selected')).toBe(true);
    expect(eventLog.selected).toBe(historyEvents[1]);
    expect(select).toHaveBeenCalledExactlyOnceWith(historyEvents[1]);
    expect(selectedEvents).toEqual([historyEvents[1]]);
    expect(selectedEvents[0]).toBe(historyEvents[1]);
    const keyboardDetails = Array.from(fixture.nativeElement.querySelectorAll('table.EventLogDetails tbody tr')) as HTMLTableRowElement[];
    expect(keyboardDetails.slice(4).map(row => row.querySelector('td')?.textContent?.trim())).toEqual(['Owner changed', 'Assigned to the triage team']);

    rows[0].click();
    fixture.detectChanges();
    expect(rows[0].classList.contains('EventLogTable-Selected')).toBe(true);
    expect(eventLog.selected).toBe(historyEvents[0]);
    expect(select).toHaveBeenCalledTimes(2);
    expect(select).toHaveBeenNthCalledWith(2, historyEvents[0]);
    expect(selectedEvents).toEqual([historyEvents[1], historyEvents[0]]);
    expect(selectedEvents[1]).toBe(historyEvents[0]);

    const detailRows = Array.from(fixture.nativeElement.querySelectorAll('table.EventLogDetails tbody tr')) as HTMLTableRowElement[];
    expect(detailRows).toHaveLength(6);
    expect(detailRows.map(row => [row.querySelector('th')?.textContent?.trim(), row.querySelector('td')?.textContent?.trim()])).toEqual([
      ['Date', expect.any(String)],
      ['Author', 'Justin SMITH'],
      ['End state', 'Open'],
      ['Event', 'Create case'],
      ['Summary', 'Case created'],
      ['Comment', 'Initial note']
    ]);
    expect(fixture.debugElement.query(By.directive(EventLogTableComponent))).toBeTruthy();
  });

  it('emits the clicked event ID from a rendered timeline link', () => {
    storedUserDetails = JSON.stringify({ roles: [] });
    const fixture = TestBed.createComponent(EventLogComponent);
    fixture.componentInstance.events = historyEvents;
    const onCaseHistory = vi.fn();
    fixture.componentInstance.onCaseHistory.subscribe(onCaseHistory);
    fixture.detectChanges();
    const eventLogTable = fixture.debugElement.query(By.directive(EventLogTableComponent)).componentInstance as EventLogTableComponent;
    expect(eventLogTable.onCaseHistory.observers).toHaveLength(1);

    const links = Array.from(fixture.nativeElement.querySelectorAll('#case-timeline a')) as HTMLAnchorElement[];
    expect(links).toHaveLength(2);

    links[1].click();

    expect(onCaseHistory).toHaveBeenCalledExactlyOnceWith(historyEvents[1].id);
  });

  it('renders external-user event names without history links and dashes empty detail fields', () => {
    storedUserDetails = JSON.stringify({ roles: ['pui-case-manager'] });
    const externalEvents = historyEvents.map((event, index) => index === 1
      ? { ...event, summary: '', comment: '' }
      : event);
    const fixture = TestBed.createComponent(CaseHistoryViewerFieldComponent);
    fixture.componentInstance.caseField = { value: externalEvents } as typeof fixture.componentInstance.caseField;
    fixture.detectChanges();
    const table = fixture.nativeElement.querySelector('table.EventLogTable') as HTMLTableElement;
    const rows = Array.from(table.querySelectorAll('tbody tr')) as HTMLTableRowElement[];
    const eventLabels = Array.from(table.querySelectorAll('span.event-link')) as HTMLSpanElement[];

    expect(rows).toHaveLength(2);
    expect(table.querySelectorAll('a.event-link')).toHaveLength(0);
    expect(eventLabels.map(label => label.textContent?.trim())).toEqual(['Create case', 'Update case']);
    expect(eventLabels.map(label => label.getAttribute('aria-label'))).toEqual(['Create case', 'Update case']);

    rows[1].click();
    fixture.detectChanges();
    const details = Array.from(fixture.nativeElement.querySelectorAll('table.EventLogDetails tbody tr')) as HTMLTableRowElement[];
    expect(details[4].querySelector('td')?.textContent?.trim()).toBe('-');
    expect(details[5].querySelector('td')?.textContent?.trim()).toBe('-');
  });
});
