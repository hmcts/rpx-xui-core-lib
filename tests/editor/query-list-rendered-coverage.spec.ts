import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { CaseQueriesCollection, QueryListComponent, QueryReadModule } from '@hmcts/rpx-xui-core-lib/case/query-read';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';

export const registered = true;

const fixtures: ComponentFixture<QueryListComponent>[] = [];

async function mount(collection: CaseQueriesCollection): Promise<ComponentFixture<QueryListComponent>> {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [QueryReadModule],
    providers: [
      provideRouter([]),
      {
        provide: RpxTranslationService,
        useValue: {
          language: 'en',
          language$: new BehaviorSubject('en'),
          getTranslation$: (value: string) => of(value),
          getTranslationWithReplacements$: (value: string) => of(value)
        }
      }
    ]
  }).compileComponents();

  const fixture = TestBed.createComponent(QueryListComponent);
  fixtures.push(fixture);
  document.body.appendChild(fixture.nativeElement);
  fixture.componentRef.setInput('caseQueriesCollection', collection);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

afterEach(() => {
  for (const fixture of fixtures.splice(0)) {
    fixture.destroy();
    fixture.nativeElement.remove();
  }
  TestBed.resetTestingModule();
});

describe('QueryListComponent rendered contracts', () => {
  it('renders only parent queries with their visible values and emits the selected query', async () => {
    const fixture = await mount({
      partyName: 'Applicant Ada',
      roleOnCase: 'Applicant',
      caseMessages: [
        { id: 'row-1', value: {
          id: 'query-1', subject: 'First query', name: 'Applicant Ada', body: 'Question',
          isHearingRelated: 'No', createdOn: new Date('2026-10-01T12:00:00.000Z'), createdBy: 'user-1'
        } },
        { id: 'row-2', value: {
          id: 'reply-1', parentId: 'query-1', subject: 'First query', name: 'Caseworker Rowan', body: 'Response',
          messageType: 'Respond', isHmctsStaff: 'Yes', isHearingRelated: 'No',
          createdOn: new Date('2026-10-02T12:00:00.000Z'), createdBy: 'staff-1'
        } },
        { id: 'row-3', value: {
          id: 'query-2', subject: 'Second query', name: 'Caseworker Morgan', body: 'Question',
          isHmctsStaff: 'Yes', isHearingRelated: 'No', createdOn: new Date('2026-10-03T12:00:00.000Z'), createdBy: 'staff-2'
        } },
        { id: 'row-4', value: {
          id: 'reply-2', parentId: 'query-2', subject: 'Second query', name: 'Applicant Riley', body: 'Follow-up',
          messageType: 'Followup', isHmctsStaff: 'No', isHearingRelated: 'No',
          createdOn: new Date('2026-10-04T12:00:00.000Z'), createdBy: 'user-2'
        } }
      ]
    });
    const root = fixture.nativeElement as HTMLElement;
    const rows = Array.from(root.querySelectorAll<HTMLTableRowElement>('tbody tr'));

    expect(root.querySelector('.query-list__caption-text')?.textContent?.trim()).toBe('Applicant Ada');
    expect(rows).toHaveLength(2);
    expect(rows.map(row => row.cells[0].textContent?.trim())).toEqual(['First query', 'Second query']);
    const firstQuery = fixture.componentInstance.queryListData!.queries[0];
    expect(rows[0].cells[0].textContent?.trim()).toBe(firstQuery.subject);
    expect(rows[0].cells[1].textContent?.trim()).toBe(firstQuery.name);
    expect(rows[0].cells[2].textContent?.replace(/\s+/g, ' ').trim()).toContain('Caseworker Rowan - HMCTS');
    expect(rows[1].cells[1].textContent?.replace(/\s+/g, ' ').trim()).toContain('Caseworker Morgan - HMCTS');
    expect(rows[1].cells[2].textContent).toContain('Applicant Riley');
    expect(rows[1].cells[2].textContent).not.toContain('HMCTS');
    expect(rows[0].cells).toHaveLength(6);
    expect(new Date(rows[0].cells[3].textContent!.trim())).toEqual(firstQuery.lastSubmittedDate);
    expect(new Date(rows[0].cells[4].textContent!.trim())).toEqual(firstQuery.lastResponseDate);
    expect(rows[0].cells[5].textContent?.trim()).toBe(firstQuery.responseStatus);

    const selected: unknown[] = [];
    fixture.componentInstance.selectedQuery.subscribe(query => selected.push(query));
    await userEvent.click(rows[0].querySelector<HTMLButtonElement>('button.govuk-js-link')!);
    expect(selected).toEqual([fixture.componentInstance.queryListData?.queries[0]]);
  });

  it('sorts subject, submission and response dates, and submitter through rendered headers in both directions', async () => {
    const fixture = await mount({
      partyName: 'Applicant Ada',
      roleOnCase: 'Applicant',
      caseMessages: [
        { id: 'row-z', value: {
          id: 'query-z', subject: 'Zulu', name: 'Applicant Z', body: 'Question',
          isHearingRelated: 'No', createdOn: new Date('2026-10-01T12:00:00.000Z'), createdBy: 'user-z'
        } },
        { id: 'reply-z', value: {
          id: 'reply-z', parentId: 'query-z', name: 'Zoe', body: 'Response', messageType: 'Respond',
          isHearingRelated: 'No', createdOn: new Date('2026-10-04T12:00:00.000Z'), createdBy: 'staff-z'
        } },
        { id: 'row-a', value: {
          id: 'query-a', subject: 'Alpha', name: 'Applicant A', body: 'Question',
          isHearingRelated: 'No', createdOn: new Date('2026-10-02T12:00:00.000Z'), createdBy: 'user-a'
        } },
        { id: 'reply-a', value: {
          id: 'reply-a', parentId: 'query-a', name: 'Amy', body: 'Response', messageType: 'Respond',
          isHearingRelated: 'No', createdOn: new Date('2026-10-03T12:00:00.000Z'), createdBy: 'staff-a'
        } }
      ]
    });
    const root = fixture.nativeElement as HTMLElement;
    const subjects = () => Array.from(root.querySelectorAll<HTMLTableRowElement>('tbody tr')).map(row => row.cells[0].textContent?.trim());
    const clickHeader = async (label: string) => {
      const button = Array.from(root.querySelectorAll<HTMLButtonElement>('thead button')).find(item => item.textContent?.trim() === label);
      expect(button, `missing ${label} sort button`).toBeDefined();
      await userEvent.click(button!);
    };

    await clickHeader('Query subject');
    expect(subjects()).toEqual(['Alpha', 'Zulu']);
    await clickHeader('Query subject');
    expect(subjects()).toEqual(['Zulu', 'Alpha']);

    await clickHeader('Last response date');
    expect(subjects()).toEqual(['Alpha', 'Zulu']);
    await clickHeader('Last response date');
    expect(subjects()).toEqual(['Zulu', 'Alpha']);

    await clickHeader('Last submission date');
    expect(subjects()).toEqual(['Zulu', 'Alpha']);
    await clickHeader('Last submission date');
    expect(subjects()).toEqual(['Alpha', 'Zulu']);

    await clickHeader('Last submitted by');
    expect(subjects()).toEqual(['Alpha', 'Zulu']);
    await clickHeader('Last submitted by');
    expect(subjects()).toEqual(['Zulu', 'Alpha']);
  });

  it('renders no rows when the initial collection input is undefined', async () => {
    const fixture = await mount(undefined as unknown as CaseQueriesCollection);
    const root = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.queryListData).toBeUndefined();
    expect(root.querySelectorAll('tbody tr')).toHaveLength(0);
  });

  it('replaces rendered query rows when the collection input changes', async () => {
    const fixture = await mount({
      partyName: 'First party',
      roleOnCase: 'Applicant',
      caseMessages: [{
        id: 'first-row',
        value: {
          id: 'first-query', subject: 'Old query', name: 'Applicant Ada', body: 'Question',
          isHearingRelated: 'No', createdOn: new Date('2026-10-01T12:00:00.000Z'), createdBy: 'user-1'
        }
      }]
    });
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.query-list__caption-text')?.textContent?.trim()).toBe('First party');
    expect(Array.from(root.querySelectorAll<HTMLTableRowElement>('tbody tr')).map(row => row.cells[0].textContent?.trim())).toEqual(['Old query']);

    fixture.componentRef.setInput('caseQueriesCollection', {
      partyName: 'Replacement party',
      roleOnCase: 'Respondent',
      caseMessages: [{
        id: 'replacement-row',
        value: {
          id: 'replacement-query', subject: 'New query', name: 'Respondent Riley', body: 'Question',
          isHearingRelated: 'No', createdOn: new Date('2026-10-05T12:00:00.000Z'), createdBy: 'user-2'
        }
      }]
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('.query-list__caption-text')?.textContent?.trim()).toBe('Replacement party');
    expect(Array.from(root.querySelectorAll<HTMLTableRowElement>('tbody tr')).map(row => row.cells[0].textContent?.trim())).toEqual(['New query']);
  });
});
