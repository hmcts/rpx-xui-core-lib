import { TestBed } from '@angular/core/testing';
import { CaseFlagFieldState, CaseFlagSummaryListComponent, FlagsReadModule } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import { CaseFlagDisplayContextParameter, CaseFlagStatus, FlagDetail } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

const context = CaseFlagDisplayContextParameter;
const step = CaseFlagFieldState;
const flag: FlagDetail = {
  name: 'Support', name_cy: 'Cymorth', otherDescription: 'Synthetic support', otherDescription_cy: 'Cymorth prawf',
  subTypeValue: 'Hearing', subTypeValue_cy: 'Gwrandawiad', flagComment: 'Original comment', flagComment_cy: 'Sylw prawf',
  flagStatusReasonChange: 'Synthetic update reason', status: CaseFlagStatus.ACTIVE, flagCode: 'FLAG',
  hearingRelevant: false, path: [], dateTimeCreated: '2026-01-02'
};
const language$ = new BehaviorSubject<'en' | 'cy'>('en');

function renderSummary(displayContextParameter: string, overrides: Partial<FlagDetail> = {}) {
  const fixture = TestBed.createComponent(CaseFlagSummaryListComponent);
  fixture.componentInstance.displayContextParameter = displayContextParameter;
  fixture.componentInstance.flagForSummaryDisplay = {
    partyName: 'Synthetic party', flagDetail: { ...flag, ...overrides }, flagsCaseFieldId: 'flags', visibility: ''
  };
  fixture.detectChanges();
  return fixture;
}

function summaryRows(root: HTMLElement): Map<string, string> {
  return new Map(Array.from(root.querySelectorAll('.govuk-summary-list__row'), row => [
    row.querySelector('dt').textContent.trim(),
    row.querySelector('dd.govuk-summary-list__value').textContent.trim()
  ]));
}

describe('Case flag summary rendered contracts', () => {
  beforeEach(async () => {
    language$.next('en');
    await TestBed.configureTestingModule({
      imports: [FlagsReadModule],
      providers: [{ provide: RpxTranslationService, useValue: {
        language$, get language() { return language$.value; },
        getTranslation$: (phrase: string) => of(phrase === 'Reason for change' && language$.value === 'cy' ? 'Rheswm dros newid' : phrase)
      } }]
    }).compileComponents();
  });

  it('shows the internal v2.1 change reason in Welsh and leaves out an empty reason row', () => {
    language$.next('cy');
    const internal = renderSummary(context.UPDATE_2_POINT_1);
    const rows = summaryRows(internal.nativeElement);
    expect(rows.get('Status')).toBe(CaseFlagStatus.ACTIVE);
    expect(rows.get('Rheswm dros newid')).toBe('Synthetic update reason');
    expect(rows.has('Reason for change')).toBe(false);
    expect(Array.from(rows.values())).toContain('Cymorth - Synthetic support - Gwrandawiad');
    internal.destroy();

    const empty = renderSummary(context.UPDATE_2_POINT_1, {
      flagStatusReasonChange: '', otherDescription_cy: '', flagComment_cy: ''
    });
    const emptyRows = summaryRows(empty.nativeElement);
    expect(emptyRows.size).toBe(4);
    expect(emptyRows.get('Status')).toBe(CaseFlagStatus.ACTIVE);
    expect(emptyRows.has('Rheswm dros newid')).toBe(false);
    empty.destroy();
  });

  it('keeps bilingual detail rows internal and shows only the update comment externally', () => {
    const internal = renderSummary(context.UPDATE);
    expect(Array.from(summaryRows(internal.nativeElement).values())).toEqual([
      'Synthetic party', 'Support - Synthetic support - Hearing', 'Cymorth prawf', 'Original comment', 'Sylw prawf', CaseFlagStatus.ACTIVE
    ]);
    internal.destroy();

    const external = renderSummary(context.UPDATE_EXTERNAL);
    expect(Array.from(summaryRows(external.nativeElement).values())).toEqual([
      'Synthetic party', 'Support - Synthetic support - Hearing', 'Synthetic update reason', CaseFlagStatus.ACTIVE
    ]);
    external.destroy();
  });

  it('renders pinned Create Case Flag summary rows across six source cases', () => {
    const englishOnly = { name_cy: '', otherDescription_cy: '', subTypeValue_cy: '', flagComment_cy: '' };
    const standardFlag = { ...englishOnly, otherDescription: '', subTypeValue: '' };
    const cases = [
      {
        source: 'Create with comments', mode: context.CREATE, header: 'Add flag to', overrides: standardFlag,
        expected: ['Synthetic party', 'Support', 'Original comment', CaseFlagStatus.ACTIVE]
      },
      {
        source: 'Create without comments', mode: context.CREATE, header: 'Add flag to', overrides: { ...standardFlag, flagComment: '' },
        expected: ['Synthetic party', 'Support', CaseFlagStatus.ACTIVE]
      },
      {
        source: 'Create Other with description', mode: context.CREATE, header: 'Add flag to',
        overrides: { ...englishOnly, name: 'Other', otherDescription: 'A different flag', subTypeValue: '' },
        expected: ['Synthetic party', 'Other - A different flag', 'Original comment', CaseFlagStatus.ACTIVE]
      },
      {
        source: 'Create with subtype', mode: context.CREATE, header: 'Add flag to',
        overrides: { ...englishOnly, name: 'Sign Language Interpreter', otherDescription: '', subTypeValue: 'British Sign Language (BSL)' },
        expected: ['Synthetic party', 'Sign Language Interpreter - British Sign Language (BSL)', 'Original comment', CaseFlagStatus.ACTIVE]
      },
      {
        source: 'External Create with comments', mode: context.CREATE_EXTERNAL, header: 'Add support to',
        overrides: standardFlag,
        expected: ['Synthetic party', 'Support', 'Original comment', CaseFlagStatus.ACTIVE]
      },
      {
        source: 'v2.1 Create with comments', mode: context.CREATE_2_POINT_1, header: 'Add flag to',
        overrides: standardFlag,
        expected: ['Synthetic party', 'Support', 'Original comment', CaseFlagStatus.ACTIVE]
      }
    ];

    for (const { source, mode, header, overrides, expected } of cases) {
      const fixture = renderSummary(mode, overrides);
      expect(fixture.nativeElement.querySelector('dt').textContent.trim(), source).toBe(header);
      expect(Array.from(summaryRows(fixture.nativeElement).values()), source).toEqual(expected);
      fixture.destroy();
    }
  });

  it('renders and emits the exact Change actions for create and manage flag versions', () => {
    const cases = [
      { mode: context.CREATE, bilingual: false, expected: [step.FLAG_LOCATION, step.FLAG_TYPE, step.FLAG_COMMENTS] },
      { mode: context.CREATE_EXTERNAL, bilingual: false, expected: [step.FLAG_LOCATION, step.FLAG_TYPE, step.FLAG_COMMENTS] },
      { mode: context.UPDATE, bilingual: false, expected: [step.FLAG_MANAGE_CASE_FLAGS, step.FLAG_UPDATE, step.FLAG_UPDATE] },
      { mode: context.UPDATE_EXTERNAL, bilingual: false, expected: [step.FLAG_MANAGE_CASE_FLAGS, step.FLAG_UPDATE, step.FLAG_UPDATE] },
      { mode: context.CREATE_2_POINT_1, bilingual: true, expected: [
        step.FLAG_LOCATION, step.FLAG_TYPE, step.FLAG_TYPE, step.FLAG_COMMENTS, step.FLAG_COMMENTS, step.FLAG_STATUS
      ] },
      { mode: context.UPDATE_2_POINT_1, bilingual: true, expected: [
        step.FLAG_MANAGE_CASE_FLAGS, step.FLAG_UPDATE, step.FLAG_UPDATE_WELSH_TRANSLATION, step.FLAG_UPDATE,
        step.FLAG_UPDATE_WELSH_TRANSLATION, step.FLAG_UPDATE, step.FLAG_UPDATE
      ] }
    ];
    for (const { mode, bilingual, expected } of cases) {
      const fixture = renderSummary(mode, bilingual ? {} : { otherDescription_cy: '', flagComment_cy: '' });
      const root = fixture.nativeElement as HTMLElement;
      const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('a.govuk-link'));
      const eventValues: number[] = [];
      const subscription = fixture.componentInstance.changeButtonEmitter.subscribe(value => eventValues.push(value));
      const statusRow = Array.from(root.querySelectorAll('.govuk-summary-list__row'))
        .find(row => row.querySelector('dt').textContent.trim() === 'Status');
      expect(Boolean(statusRow.querySelector('a.govuk-link')), mode).toBe(bilingual);
      for (const link of links) link.click();
      expect(eventValues, mode).toEqual(expected);
      subscription.unsubscribe();
      fixture.destroy();
    }
  });
});
