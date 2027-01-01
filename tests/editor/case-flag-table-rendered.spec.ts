import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CaseFlagStatus, FlagDetail, FlagsWithFormGroupPath } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFlagTableComponent, FlagsReadModule, PVP_DISPLAY_TEXT, PVP_FLAG_CODE } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject, map, of } from 'rxjs';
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
      language$,
      getTranslation$: (value: string) => value === 'Update Reason'
        ? language$.pipe(map(language => language === 'cy' ? 'Rheswm dros ddiweddaru' : value))
        : of(value)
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
  it('renders the language interpreter subtype in the second flag row', async () => {
    await render([
      flag({ id: 'pvp', name: 'Original PVP label', flagCode: PVP_FLAG_CODE }),
      flag({ id: 'interpreter', name: 'Sign Language Interpreter', subTypeValue: 'British Sign Language (BSL)', subTypeKey: 'bfi', flagCode: '' })
    ]);

    const tableRows = rows();
    expect(tableRows).toHaveLength(2);
    expect(tableRows.map(row => row.querySelectorAll('td').length)).toEqual([5, 5]);
    expect(tableRows[1].querySelectorAll('td')[0].textContent).toContain('British Sign Language (BSL)');
  });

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
    expect(Array.from(root.querySelectorAll('thead th'), header => header.textContent?.trim())).toEqual([
      'Case flags', 'Comments', 'Creation date', 'Last modified', 'Flag status'
    ]);
    expect(root.querySelector('#case-viewer-field-label')).toBeNull();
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
    await render([
      flag({
        name: '', name_cy: 'Enw Cymraeg',
        otherDescription: 'English fallback', otherDescription_cy: '',
        subTypeValue: 'English subtype', subTypeValue_cy: 'Isdeip Cymraeg',
        flagComment: 'English comment', flagComment_cy: 'Sylw Cymraeg'
      }),
      flag({
        id: 'welsh-other', name: 'Sign Language Interpreter', name_cy: 'Dehonglydd Iaith Arwyddion',
        otherDescription: 'English description for Other',
        otherDescription_cy: 'Disgrifiad Cymraeg ar gyfer Arall',
        subTypeValue: 'British Sign Language (BSL)',
        subTypeValue_cy: 'Iaith Arwyddion Prydain (BSL)',
        flagComment: 'An English comment', flagComment_cy: 'Sylw Cymreig', flagCode: ''
      })
    ]);
    const root = fixture!.nativeElement as HTMLElement;
    const nameCell = rows()[0].querySelectorAll('td')[0];
    const commentCell = rows()[0].querySelectorAll('td')[1];
    const welshNameCell = rows()[1].querySelectorAll('td')[0];
    const welshCommentCell = rows()[1].querySelectorAll('td')[1];

    expect(nameCell.textContent).toContain('Enw Cymraeg');
    expect(nameCell.textContent).toContain('English fallback');
    expect(nameCell.textContent).toContain('Isdeip Cymraeg');
    expect(commentCell.textContent).toContain('Sylw Cymraeg');
    expect(root.textContent).not.toContain('English comment');
    expect(welshNameCell.textContent).toContain('Dehonglydd Iaith Arwyddion');
    expect(welshNameCell.textContent).toContain('Disgrifiad Cymraeg ar gyfer Arall');
    expect(welshNameCell.textContent).toContain('Iaith Arwyddion Prydain (BSL)');
    expect(welshCommentCell.textContent).toContain('Sylw Cymreig');
  });

  it('renders the complete English flag name, Other description, subtype, and comment', async () => {
    await render([flag({
      name: 'Sign Language Interpreter', otherDescription: 'English description for Other',
      subTypeValue: 'British Sign Language (BSL)', flagComment: 'An English comment', flagCode: ''
    })]);
    const cells = rows()[0].querySelectorAll('td');

    expect(cells[0].textContent).toContain('Sign Language Interpreter');
    expect(cells[0].textContent).toContain('English description for Other');
    expect(cells[0].textContent).toContain('British Sign Language (BSL)');
    expect(cells[1].textContent).toContain('An English comment');
  });

  it('shows update reasons to internal users for Inactive and Not approved flags but hides them externally', async () => {
    const welshOnly = [
      flag({ id: 'absent', status: CaseFlagStatus.NOT_APPROVED, flagUpdateComment_cy: 'Heb ei gymeradwyo' }),
      flag({ id: 'empty', status: CaseFlagStatus.INACTIVE, flagUpdateComment: '', flagUpdateComment_cy: 'Wedi dod i ben' }),
      flag({ id: 'null', status: CaseFlagStatus.INACTIVE, flagUpdateComment: null, flagUpdateComment_cy: 'Wedi cau' })
    ];
    const details = [
      flag({ id: 'inactive', status: CaseFlagStatus.INACTIVE,
        flagUpdateComment: 'Inactive reason', flagUpdateComment_cy: 'Rheswm Cymraeg' }),
      flag({ id: 'not-approved', status: CaseFlagStatus.NOT_APPROVED, flagUpdateComment: 'Approval reason' }),
      ...welshOnly,
      flag({ id: 'active', status: CaseFlagStatus.ACTIVE, flagUpdateComment_cy: 'Rheswm cudd' })
    ];
    await render(details);
    const root = fixture!.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Update Reason: Inactive reason');
    expect(root.textContent).toContain('Update Reason: Approval reason');
    for (const detail of welshOnly) {
      expect(root.textContent).toContain(`Update Reason: ${detail.flagUpdateComment_cy}`);
    }
    expect(root.textContent).not.toContain('Rheswm cudd');

    language$.next('cy');
    fixture!.detectChanges();
    expect(root.textContent).toContain('Rheswm dros ddiweddaru: Rheswm Cymraeg');
    expect(root.textContent).toContain('Rheswm dros ddiweddaru: Approval reason');
    for (const detail of welshOnly) {
      expect(root.textContent).toContain(`Rheswm dros ddiweddaru: ${detail.flagUpdateComment_cy}`);
    }
    expect(root.textContent).not.toContain('Rheswm cudd');
    expect(root.textContent).not.toContain('Inactive reason');

    fixture!.destroy();
    fixture = createFixture(details, true);
    const externalText = (fixture.nativeElement as HTMLElement).textContent;
    expect(externalText).not.toContain('Rheswm dros ddiweddaru');
    expect(externalText).not.toContain('Rheswm Cymraeg');
    expect(externalText).not.toContain('Inactive reason');
    expect(externalText).not.toContain('Approval reason');
    for (const detail of welshOnly) {
      expect(externalText).not.toContain(detail.flagUpdateComment_cy);
    }
    language$.next('en');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Update Reason:');
    for (const detail of welshOnly) {
      expect(fixture.nativeElement.textContent).not.toContain(detail.flagUpdateComment_cy);
    }
  });

  it('omits empty update reasons for Inactive and Not approved flags', async () => {
    await render([
      flag({ id: 'inactive-no-reason', status: CaseFlagStatus.INACTIVE, flagUpdateComment: null }),
      flag({ id: 'not-approved-no-reason', status: CaseFlagStatus.NOT_APPROVED, flagUpdateComment: undefined })
    ]);
    const root = fixture!.nativeElement as HTMLElement;

    expect(rows()).toHaveLength(2);
    expect(root.textContent).not.toContain('Update Reason: ');
  });

  it('does not render a table when flag data is absent', async () => {
    await prepareTestBed();
    fixture = TestBed.createComponent(CaseFlagTableComponent);
    fixture.componentInstance.tableCaption = 'Case level flags';
    fixture.componentInstance.firstColumnHeader = 'Case flags';
    fixture.componentInstance.flagData = null as unknown as FlagsWithFormGroupPath;
    fixture.componentInstance.caseFlagsExternalUser = false;
    fixture.detectChanges();

    expect((fixture!.nativeElement as HTMLElement).querySelector('table.govuk-table')).toBeNull();
  });

  it('uses the PVP override only for active PF0021 and retains its ordinary name when inactive', async () => {
    await render([
      flag({ id: 'pvp-active', flagCode: PVP_FLAG_CODE, name: 'Original PVP name', flagComment: 'PVP comment' }),
      flag({ id: 'pvp-inactive', flagCode: PVP_FLAG_CODE, name: 'Inactive PVP name', status: CaseFlagStatus.INACTIVE })
    ]);
    const tableRows = rows();
    const activeNameCell = tableRows[0].querySelectorAll('td')[0];
    const inactiveNameCell = tableRows[1].querySelectorAll('td')[0];
    const activePvpLabel = activeNameCell.querySelector('[class~="govuk-!-font-weight-bold"]');

    expect(activeNameCell.querySelector('svg.hmcts-banner__icon')?.getAttribute('role')).toBe('presentation');
    expect(activeNameCell.textContent).toContain(PVP_DISPLAY_TEXT);
    expect(activePvpLabel?.tagName.toLowerCase()).toBe('span');
    expect(activePvpLabel?.textContent).toContain(PVP_DISPLAY_TEXT);
    expect(activeNameCell.textContent).not.toContain('Original PVP name');
    const activePvpComment = tableRows[0].querySelectorAll('td')[1].firstElementChild;
    expect(activePvpComment?.classList).toContain('govuk-!-font-weight-bold');
    expect(activePvpComment?.textContent).toContain('PVP comment');
    expect(inactiveNameCell.querySelector('svg.hmcts-banner__icon')).toBeNull();
    expect(inactiveNameCell.querySelector('[class~="govuk-!-font-weight-bold"]')).toBeNull();
    expect(inactiveNameCell.textContent).toContain('Inactive PVP name');
    expect(inactiveNameCell.textContent).not.toContain(PVP_DISPLAY_TEXT);
    expect(tableRows[1].querySelectorAll('td')[1].firstElementChild?.classList)
      .not.toContain('govuk-!-font-weight-bold');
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
