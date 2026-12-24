import { CommonModule } from '@angular/common';
import { CUSTOM_ELEMENTS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryConfirmationComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/query-confirmation/query-confirmation.component';
import { QueryCreateContext } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/models/query-create-context.enum';
import { SessionStorageService } from '../../projects/core-lib/case/editor-source/lib/shared/services';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: string): string { return value; }
}

describe('Query confirmation rendered source parity', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each([
    { source: 'new query', context: QueryCreateContext.NEW_QUERY, staff: false, raised: 'No',
      title: 'Query submitted', body: undefined, tasks: false },
    { source: 'query response', context: QueryCreateContext.RESPOND, staff: false, raised: 'No',
      title: 'Query response submitted', body: 'This query response has been added to the case', tasks: true },
    { source: 'follow-up query', context: QueryCreateContext.FOLLOWUP, staff: false, raised: 'No',
      title: 'Query submitted', body: undefined, tasks: false },
    { source: 'new query by HMCTS staff', context: QueryCreateContext.NEW_QUERY, staff: true, raised: 'No',
      title: 'Query submitted', body: undefined, tasks: false },
    { source: 'query response by Professional user', context: QueryCreateContext.FOLLOWUP, staff: false, raised: 'Yes',
      title: 'Query response submitted', body: 'This query response has been added to the case', tasks: false },
    { source: 'follow-up query by HMCTS staff', context: QueryCreateContext.RESPOND, staff: true, raised: 'Yes',
      title: 'Query response submitted', body: 'This query response has been added to the case', tasks: true }
  ])('renders $source details and case navigation', async ({ context, staff, raised, title, body, tasks }) => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, RouterTestingModule],
      declarations: [QueryConfirmationComponent, TranslateStub],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { params: {
          cid: '1234', jurisdiction: 'J', caseType: 'T', dataid: 'query-1'
        } } } },
        { provide: SessionStorageService, useValue: { getItem: vi.fn() } }
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    }).compileComponents();

    const fixture = TestBed.createComponent(QueryConfirmationComponent);
    const component = fixture.componentInstance;
    component.queryCreateContext = context;
    component.eventResponseData = {
      partyName: 'Party Name', roleOnCase: 'Role on Case', caseMessages: [
        { id: 'ccd-query-1', value: { id: 'query-1', isHmctsStaff: raised } },
        { id: 'ccd-response-1', value: { id: 'response-1', parentId: 'query-1' } }
      ]
    } as never;
    vi.spyOn(component, 'isJudiciaryUser').mockReturnValue(false);
    vi.spyOn(component, 'isInternalUser').mockReturnValue(staff);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.govuk-panel__title')?.textContent.trim()).toBe(title);
    if (body) {
      expect(root.querySelector('.govuk-panel__body')?.textContent.trim()).toBe(body);
    }
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('a.govuk-link'));
    expect(links.map(link => link.textContent.trim())).toEqual(tasks
      ? ['return to tasks', 'Go back to the case']
      : ['Go back to the case']);
    expect(links.at(-1)?.getAttribute('href')).toBe('/cases/case-details/J/T/1234');
    if (tasks) {
      expect(links[0].getAttribute('href')).toBe('/cases/case-details/J/T/1234#Tasks');
    }
    fixture.destroy();
  });
});
