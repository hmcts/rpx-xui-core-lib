import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CaseFlagStatus, FlagDetail, FlagsWithFormGroupPath } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFlagTableComponent, FlagsReadModule, PVP_DISPLAY_TEXT, PVP_FLAG_CODE } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;

let fixture: ComponentFixture<CaseFlagTableComponent> | undefined;
const language$ = new BehaviorSubject<'en' | 'cy'>('en');

function flag(overrides: Partial<FlagDetail> = {}): FlagDetail {
  return {
    id: 'flag-1', name: 'English flag', subTypeValue: '', subTypeKey: '', otherDescription: '', flagComment: '',
    dateTimeCreated: new Date('2021-09-09T00:00:00Z'), dateTimeModified: new Date('2021-10-10T00:00:00Z'),
    path: [], hearingRelevant: false, flagCode: 'OTHER', status: CaseFlagStatus.ACTIVE, ...overrides
  };
}

function data(details: FlagDetail[] | null): FlagsWithFormGroupPath {
  return {
    flags: { partyName: 'Alex Morgan', details }, pathToFlagsFormGroup: 'flags', caseField: null
  } as unknown as FlagsWithFormGroupPath;
}

async function prepareTestBed() {
  await TestBed.configureTestingModule({
    imports: [FlagsReadModule],
    providers: [{ provide: RpxTranslationService, useValue: {
      language$, getTranslation$: (value: string) => of(value)
    } }]
  }).compileComponents();

}

function createFixture(details: FlagDetail[] | null, externalUser = false) {
  fixture = TestBed.createComponent(CaseFlagTableComponent);
  fixture.componentInstance.tableCaption = 'Case level flags';
  fixture.componentInstance.firstColumnHeader = 'Case flags';
  fixture.componentInstance.flagData = data(details);
  fixture.componentInstance.caseFlagsExternalUser = externalUser;
  fixture.detectChanges();
  return fixture;
}

async function render(details: FlagDetail[] | null, externalUser = false) {
  await prepareTestBed();
  return createFixture(details, externalUser);
}

function rows(): HTMLElement[] {
  return Array.from((fixture!.nativeElement as HTMLElement).querySelectorAll('tbody.govuk-table__body:last-of-type tr[scope="row"]'));
}

afterEach(() => {
  fixture?.destroy();
  fixture = undefined;
  language$.next('en');
});

describe('Case flag table rendered contracts', () => {
  it('renders the supplied caption and column heading with all four translated status tags and formatted dates', async () => {
    const details = [
      flag({ id: 'active', name: 'Active flag', status: CaseFlagStatus.ACTIVE }),
      flag({ id: 'inactive', name: 'Inactive flag', status: CaseFlagStatus.INACTIVE }),
      flag({ id: 'requested', name: 'Requested flag', status: CaseFlagStatus.REQUESTED }),
      flag({ id: 'not-approved', name: 'Not approved flag', status: CaseFlagStatus.NOT_APPROVED })
    ];
    await render(details);
    const root = fixture!.nativeElement as HTMLElement;
    const tableRows = rows();

    expect(root.querySelector('caption')?.textContent?.trim()).toBe('Case level flags');
    expect(root.querySelector('thead th')?.textContent?.trim()).toBe('Case flags');
    expect(tableRows).toHaveLength(4);
    expect(tableRows.map(row => row.querySelector('.cell-flag-status strong')?.textContent?.trim()))
      .toEqual(['Active', 'Inactive', 'Requested', 'Not approved']);
    expect(tableRows.map(row => row.querySelector('.cell-flag-status strong')?.className)).toEqual([
      'govuk-tag govuk-tag--turquoise', 'govuk-tag govuk-tag--grey',
      'govuk-tag govuk-tag--yellow', 'govuk-tag govuk-tag--red'
    ]);
    expect(tableRows[0].querySelectorAll('td')[2].textContent?.trim()).toBe('09 Sep 2021');
    expect(tableRows[0].querySelectorAll('td')[3].textContent?.trim()).toBe('10 Oct 2021');
  });

  it('renders Welsh flag values and falls back to supplied English fields when Welsh text is absent', async () => {
    language$.next('cy');
    await render([flag({
      name: '', name_cy: 'Enw Cymraeg',
      otherDescription: 'English fallback', otherDescription_cy: '',
      subTypeValue: 'English subtype', subTypeValue_cy: 'Isdeip Cymraeg',
      flagComment: 'English comment', flagComment_cy: 'Sylw Cymraeg'
    })]);
    const root = fixture!.nativeElement as HTMLElement;
    const nameCell = rows()[0].querySelectorAll('td')[0];
    const commentCell = rows()[0].querySelectorAll('td')[1];

    expect(nameCell.textContent).toContain('Enw Cymraeg');
    expect(nameCell.textContent).toContain('English fallback');
    expect(nameCell.textContent).toContain('Isdeip Cymraeg');
    expect(commentCell.textContent).toContain('Sylw Cymraeg');
    expect(root.textContent).not.toContain('English comment');
  });

  it('shows update reasons to internal users for Inactive and Not approved flags but hides them externally', async () => {
    await render([
      flag({ id: 'inactive', status: CaseFlagStatus.INACTIVE, flagUpdateComment: 'Inactive reason' }),
      flag({ id: 'not-approved', status: CaseFlagStatus.NOT_APPROVED, flagUpdateComment: 'Approval reason' })
    ]);
    const root = fixture!.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Update Reason: Inactive reason');
    expect(root.textContent).toContain('Update Reason: Approval reason');
    fixture!.destroy();
    fixture = createFixture([
      flag({ id: 'inactive', status: CaseFlagStatus.INACTIVE, flagUpdateComment: 'Inactive reason' }),
      flag({ id: 'not-approved', status: CaseFlagStatus.NOT_APPROVED, flagUpdateComment: 'Approval reason' })
    ], true);
    expect((fixture!.nativeElement as HTMLElement).textContent).not.toContain('Update Reason: Inactive reason');
    expect((fixture!.nativeElement as HTMLElement).textContent).not.toContain('Update Reason: Approval reason');
  });

  it('uses the PVP override only for active PF0021 and retains its ordinary name when inactive', async () => {
    await render([
      flag({ id: 'pvp-active', flagCode: PVP_FLAG_CODE, name: 'Original PVP name', flagComment: 'PVP comment' }),
      flag({ id: 'pvp-inactive', flagCode: PVP_FLAG_CODE, name: 'Inactive PVP name', status: CaseFlagStatus.INACTIVE })
    ]);
    const tableRows = rows();
    const activeNameCell = tableRows[0].querySelectorAll('td')[0];
    const inactiveNameCell = tableRows[1].querySelectorAll('td')[0];

    expect(activeNameCell.querySelector('svg.hmcts-banner__icon')?.getAttribute('role')).toBe('presentation');
    expect(activeNameCell.textContent).toContain(PVP_DISPLAY_TEXT);
    expect(activeNameCell.textContent).not.toContain('Original PVP name');
    expect(tableRows[0].querySelectorAll('td')[1].firstElementChild?.classList)
      .toContain('govuk-!-font-weight-bold');
    expect(inactiveNameCell.querySelector('svg.hmcts-banner__icon')).toBeNull();
    expect(inactiveNameCell.textContent).toContain('Inactive PVP name');
    expect(inactiveNameCell.textContent).not.toContain(PVP_DISPLAY_TEXT);
  });

  it('renders the None row when details are absent or empty', async () => {
    await render(null);
    const root = fixture!.nativeElement as HTMLElement;
    expect(root.querySelector('tbody td[colspan="5"]')?.textContent?.trim()).toBe('None');
    expect(rows()).toHaveLength(0);

    fixture!.destroy();
    fixture = createFixture([]);
    expect((fixture!.nativeElement as HTMLElement).querySelector('tbody td[colspan="5"]')?.textContent?.trim()).toBe('None');
    expect(rows()).toHaveLength(0);
  });
});
