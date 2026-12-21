import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { CaseFlagFieldState, CaseFlagSummaryListComponent, FlagsReadModule, ReadCaseFlagFieldComponent } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import { CaseField, CaseFlagDisplayContextParameter, CaseFlagStatus, FlagDetail, FlagDetailDisplayWithFormGroupPath } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFlagStateService, PaletteContext } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

const context = CaseFlagDisplayContextParameter;
const step = CaseFlagFieldState;
const flag: FlagDetail = {
  name: 'Support', name_cy: 'Cymorth', otherDescription: 'Synthetic support', otherDescription_cy: 'Cymorth prawf',
  subTypeValue: 'Hearing', subTypeValue_cy: 'Gwrandawiad', flagComment: 'Original comment', flagComment_cy: 'Sylw prawf',
  flagStatusReasonChange: 'Synthetic update reason', status: CaseFlagStatus.ACTIVE, flagCode: 'FLAG',
  hearingRelevant: false, path: [], dateTimeCreated: '2026-01-02'
};
const sourceFlag: FlagDetail = {
  name: 'Flag 1', flagComment: 'First flag', dateTimeCreated: '2026-01-02',
  path: [{ id: '', value: 'Reasonable adjustment' }], hearingRelevant: false,
  flagCode: 'FL1', status: CaseFlagStatus.ACTIVE
};
const savedFlag = { ...sourceFlag, flagUpdateComment: 'Change of status' };
const savedWelshDetails = {
  flagComment_cy: 'Flag comment for Welsh', otherDescription_cy: 'Other description for Welsh'
};
const language$ = new BehaviorSubject<'en' | 'cy'>('en');

function renderSummary(displayContextParameter: string, flagDetail: FlagDetail = flag, partyName = 'Synthetic party') {
  const fixture = TestBed.createComponent(CaseFlagSummaryListComponent);
  fixture.componentInstance.displayContextParameter = displayContextParameter;
  fixture.componentInstance.flagForSummaryDisplay = {
    partyName, flagDetail: { ...flagDetail }, flagsCaseFieldId: 'flags', visibility: ''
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
      providers: [provideRouter([]), CaseFlagStateService, { provide: RpxTranslationService, useValue: {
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
      ...flag, flagStatusReasonChange: '', otherDescription_cy: '', flagComment_cy: ''
    });
    const emptyRows = summaryRows(empty.nativeElement);
    expect(emptyRows.size).toBe(4);
    expect(emptyRows.get('Status')).toBe(CaseFlagStatus.ACTIVE);
    expect(emptyRows.has('Rheswm dros newid')).toBe(false);
    empty.destroy();

    language$.next('en');
    const savedEmpty = renderSummary(context.UPDATE_2_POINT_1, { ...savedFlag, flagUpdateComment: '' }, 'Rose Bank');
    const savedRoot = savedEmpty.nativeElement as HTMLElement;
    const savedRows = savedRoot.querySelectorAll<HTMLElement>('dd.govuk-summary-list__value');
    expect(Array.from(savedRows, row => row.textContent.trim())).toEqual([
      'Rose Bank', 'Flag 1', 'First flag', CaseFlagStatus.ACTIVE
    ]);
    expect(summaryRows(savedRoot).has('Reason for change')).toBe(false);
    savedEmpty.destroy();

    language$.next('cy');
    for (const savedWelsh of ['Newid statws', '']) {
      const saved = renderSummary(context.UPDATE_2_POINT_1, { ...savedFlag, flagUpdateComment_cy: savedWelsh }, 'Rose Bank');
      try {
        const root = saved.nativeElement as HTMLElement;
        expect(Array.from(summaryRows(root).entries()).slice(3)).toEqual([
          ['Status', CaseFlagStatus.ACTIVE],
          ['Rheswm dros newid', 'Change of status'],
          ...(savedWelsh ? [['Reason for change (Welsh)', savedWelsh]] : [])
        ]);
        const welshRow = root.querySelector('.govuk-summary-list__row--no-actions');
        if (savedWelsh) {
          expect(welshRow).not.toBeNull();
          expect(welshRow.querySelector('a.govuk-link')).toBeNull();
        } else {
          expect(welshRow).toBeNull();
        }
      } finally {
        saved.destroy();
      }
    }
  });

  it('renders only the selected internal v2.1 flag reasons without mutating saved or draft state', async () => {
    language$.next('cy');
    const englishLabel = 'Rheswm dros newid';
    const welshLabel = 'Reason for change (Welsh)';
    const literalWelsh = '<strong id="reason-probe">Rheswm newydd</strong>';
    const cases: {
      name: string;
      savedWelsh?: string;
      draft: Partial<Pick<FlagDetail, 'flagStatusReasonChange' | 'flagUpdateComment_cy' | 'status'>>;
      expectedEnglish?: string;
      expectedWelsh?: string;
      status: CaseFlagStatus;
    }[] = [
      {
        name: 'renders both stored reason values', savedWelsh: 'Newid statws', draft: {},
        expectedEnglish: 'Change of status', expectedWelsh: 'Newid statws', status: CaseFlagStatus.ACTIVE
      },
      {
        name: 'omits the blank saved Welsh reason', savedWelsh: '', draft: {},
        expectedEnglish: 'Change of status', expectedWelsh: undefined, status: CaseFlagStatus.ACTIVE
      },
      {
        name: 'previews both drafts literally', savedWelsh: 'Newid statws',
        draft: { flagStatusReasonChange: 'Draft change reason', flagUpdateComment_cy: literalWelsh, status: 'INACTIVE' },
        expectedEnglish: 'Draft change reason', expectedWelsh: literalWelsh, status: CaseFlagStatus.INACTIVE
      },
      {
        name: 'keeps both stored reasons when the draft values are undefined', savedWelsh: 'Newid statws',
        draft: { flagStatusReasonChange: undefined, flagUpdateComment_cy: undefined },
        expectedEnglish: 'Change of status', expectedWelsh: 'Newid statws', status: CaseFlagStatus.ACTIVE
      },
      {
        name: 'does not fall back after an empty-string clear', savedWelsh: 'Newid statws',
        draft: { flagStatusReasonChange: '', flagUpdateComment_cy: '' },
        expectedEnglish: undefined, expectedWelsh: undefined, status: CaseFlagStatus.ACTIVE
      },
      {
        name: 'does not fall back after a null clear', savedWelsh: 'Newid statws',
        draft: { flagStatusReasonChange: null, flagUpdateComment_cy: null },
        expectedEnglish: undefined, expectedWelsh: undefined, status: CaseFlagStatus.ACTIVE
      },
      {
        name: 'renders an older saved flag without a Welsh property', savedWelsh: undefined, draft: {},
        expectedEnglish: 'Change of status', expectedWelsh: undefined, status: CaseFlagStatus.ACTIVE
      }
    ];

    for (const { name, savedWelsh, draft, expectedEnglish, expectedWelsh, status } of cases) {
      const saved: FlagDetail = {
        id: 'selected-flag', name: 'Flag 1', flagComment: 'First flag', flagCode: 'FL1', path: [],
        hearingRelevant: false, dateTimeCreated: '2026-01-02', status: CaseFlagStatus.ACTIVE,
        flagUpdateComment: 'Change of status'
      };
      if (savedWelsh !== undefined) {
        saved.flagUpdateComment_cy = savedWelsh;
      }
      const sibling: FlagDetail = {
        ...saved, id: 'sibling-flag', flagUpdateComment: 'Sibling reason', flagUpdateComment_cy: 'Rheswm arall'
      };
      const formatted = { details: [{ id: saved.id, value: saved }, { id: sibling.id, value: sibling }] };
      const raw = structuredClone(formatted);
      const rawBefore = structuredClone(raw);
      const formattedBefore = structuredClone(formatted);
      const flags = Object.assign(new CaseField(), { id: 'flags', value: raw, formatted_value: formatted });
      const selectedFlag: FlagDetailDisplayWithFormGroupPath = {
        flagDetailDisplay: { partyName: 'Rose Bank', flagsCaseFieldId: 'flags', visibility: 'Internal', flagDetail: saved },
        pathToFlagsFormGroup: 'flags',
        caseField: flags
      };
      const selectedDisplay = selectedFlag.flagDetailDisplay;
      const selectedBefore = structuredClone(selectedDisplay);
      const state = TestBed.inject(CaseFlagStateService);
      state.formGroup = new FormGroup({
        selectedManageCaseLocation: new FormControl(selectedFlag),
        ...Object.fromEntries(Object.entries(draft).map(([field, value]) => {
          const control = new FormControl<string | null | undefined>(null);
          control.setValue(value);
          return [field, control];
        }))
      });
      const launcherField = Object.assign(new CaseField(), {
        id: 'launcher', field_type: { id: 'FlagLauncher', type: 'FlagLauncher' },
        display_context_parameter: context.UPDATE_2_POINT_1
      });
      const launcher = Object.assign(new FormControl(null), {
        caseField: launcherField, component: { caseField: launcherField, selectedFlag }
      });
      const fixture = TestBed.createComponent(ReadCaseFlagFieldComponent);
      try {
        fixture.componentRef.setInput('caseField', launcherField);
        fixture.componentRef.setInput('context', PaletteContext.CHECK_YOUR_ANSWER);
        fixture.componentRef.setInput('formGroup', new FormGroup({
          launcher, flags: Object.assign(new FormControl(null), { caseField: flags })
        }));
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        const root = fixture.nativeElement as HTMLElement;
        const rows = summaryRows(root);
        expect(rows.get(welshLabel), name).toBe(expectedWelsh);
        expect(rows.get(englishLabel), name).toBe(expectedEnglish);
        expect(rows.get('Status'), name).toBe(status);
        const reasonLabels = Array.from(root.querySelectorAll('dt'), label => label.textContent.trim())
          .filter(label => label === 'Status' || label === englishLabel || label === welshLabel);
        expect(reasonLabels, name).toEqual([
          'Status',
          ...(expectedEnglish === undefined ? [] : [englishLabel]),
          ...(expectedWelsh === undefined ? [] : [welshLabel])
        ]);
        expect(rows.get('Update flag for'), name).toBe('Rose Bank');
        expect(root.querySelector('#reason-probe'), name).toBeNull();
        expect(root.querySelector('.govuk-summary-list__row--no-actions a'), name).toBeNull();
        expect(Array.from(rows.values()), name).not.toContain('Rheswm arall');
        const projection = fixture.componentInstance.flagForSummaryDisplay;
        expect(projection, name).not.toBe(selectedDisplay);
        Object.assign(projection.flagDetail, {
          flagStatusReasonChange: 'Changed draft after init',
          flagUpdateComment_cy: 'Newid ar ôl cychwyn',
          status: CaseFlagStatus.REQUESTED
        });
        fixture.detectChanges();
        expect(summaryRows(root), name).toEqual(rows);
        expect(selectedFlag.flagDetailDisplay, name).toBe(selectedDisplay);
        expect(selectedDisplay.flagDetail, name).toBe(saved);
        expect(selectedDisplay, name).toEqual(selectedBefore);
        expect(raw, name).toEqual(rawBefore);
        expect(formatted, name).toEqual(formattedBefore);
        expect(state.formGroup.value, name).toStrictEqual({ selectedManageCaseLocation: selectedFlag, ...draft });
      } finally {
        fixture.destroy();
      }
    }
  });

  it('keeps bilingual detail rows internal and shows only the update comment externally', () => {
    const storedReasons = { flagUpdateComment: 'Stored reason', flagUpdateComment_cy: 'Stored Welsh reason' };
    const internal = renderSummary(context.UPDATE, { ...flag, ...storedReasons });
    expect(Array.from(summaryRows(internal.nativeElement).values())).toEqual([
      'Synthetic party', 'Support - Synthetic support - Hearing', 'Cymorth prawf', 'Original comment', 'Sylw prawf', CaseFlagStatus.ACTIVE
    ]);
    internal.destroy();

    const external = renderSummary(context.UPDATE_EXTERNAL, { ...flag, ...storedReasons });
    expect(Array.from(summaryRows(external.nativeElement).values())).toEqual([
      'Synthetic party', 'Support - Synthetic support - Hearing', 'Synthetic update reason', CaseFlagStatus.ACTIVE
    ]);
    external.destroy();

    for (const draft of ['', null]) {
      const cleared = renderSummary(context.UPDATE_EXTERNAL, { ...savedFlag, flagStatusReasonChange: draft });
      try {
        expect(summaryRows(cleared.nativeElement).get('Comments')).toBe('');
      } finally {
        cleared.destroy();
      }
    }
  });

  it.each([
    { source: 'with a saved English comment', detail: savedFlag },
    {
      source: 'without Welsh detail rows',
      detail: { ...savedFlag, ...savedWelshDetails, flagUpdateComment: 'Update by external user' }
    }
  ])('renders the saved external Manage reason $source', ({ detail }) => {
    const fixture = renderSummary(context.UPDATE_EXTERNAL, detail, 'Rose Bank');
    try {
      const root = fixture.nativeElement as HTMLElement;
      const rows = root.querySelectorAll<HTMLElement>('dd.govuk-summary-list__value');
      expect(root.querySelector('dt').textContent.trim()).toBe('Update support for');
      expect(summaryRows(root).has('Other description (Welsh)')).toBe(false);
      expect(summaryRows(root).has('Comments (Welsh)')).toBe(false);
      expect(Array.from(rows, row => row.textContent.trim())).toEqual([
        'Rose Bank', 'Flag 1', detail.flagUpdateComment, CaseFlagStatus.ACTIVE
      ]);
    } finally {
      fixture.destroy();
    }
  });

  it('renders the source Manage Case Flags summary rows for a flag with comments', () => {
    const fixture = renderSummary(context.UPDATE, sourceFlag, 'Rose Bank');
    try {
      const root = fixture.nativeElement as HTMLElement;
      expect(Array.from(summaryRows(root).values())).toEqual([
        'Rose Bank', 'Flag 1', 'First flag', CaseFlagStatus.ACTIVE
      ]);
      expect(root.querySelector('dt')?.textContent.trim()).toBe('Update flag for');
    } finally {
      fixture.destroy();
    }
  });

  it('renders source Manage v2.1 details and saved reason together', () => {
    const fixture = renderSummary(context.UPDATE_2_POINT_1, savedFlag, 'Rose Bank');
    try {
      const root = fixture.nativeElement as HTMLElement;
      const rows = summaryRows(root);
      expect(Array.from(rows.values())).toEqual([
        'Rose Bank', 'Flag 1', 'First flag', CaseFlagStatus.ACTIVE, 'Change of status'
      ]);
      expect(rows.get('Reason for change')).toBe('Change of status');
      expect(root.querySelector('dt')?.textContent.trim()).toBe('Update flag for');
    } finally {
      fixture.destroy();
    }
  });

  it('renders the source Welsh name and subtype with the separate Welsh description row', () => {
    language$.next('cy');
    const welshSourceFlag: FlagDetail = {
      ...sourceFlag,
      flagComment: undefined,
      name_cy: 'Flag 1 (Cymraeg)',
      otherDescription: 'Other description',
      otherDescription_cy: 'Other description for Welsh',
      subTypeValue_cy: 'Sub-type value (Cymraeg)'
    };
    const fixture = renderSummary(context.UPDATE, welshSourceFlag, 'Rose Bank');
    try {
      const root = fixture.nativeElement as HTMLElement;
      const rows = summaryRows(root);
      expect(Array.from(rows.values())).toEqual([
        'Rose Bank', 'Flag 1 (Cymraeg) - Other description - Sub-type value (Cymraeg)',
        'Other description for Welsh', CaseFlagStatus.ACTIVE
      ]);
      expect(rows.get('Other description (Welsh)')).toBe('Other description for Welsh');
    } finally {
      fixture.destroy();
    }
  });

  it('renders pinned Create Case Flag summary rows across six source cases', () => {
    const englishOnly = { name_cy: '', otherDescription_cy: '', subTypeValue_cy: '', flagComment_cy: '' };
    const standardFlag = { ...englishOnly, otherDescription: '', subTypeValue: '' };
    const createSavedReason: Partial<FlagDetail> = {
      ...standardFlag, flagStatusReasonChange: undefined,
      flagUpdateComment: 'Stored reason', flagUpdateComment_cy: 'Stored Welsh reason'
    };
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
        overrides: createSavedReason,
        expected: ['Synthetic party', 'Support', 'Original comment', CaseFlagStatus.ACTIVE, 'Stored reason']
      }
    ];

    for (const { source, mode, header, overrides, expected } of cases) {
      const fixture = renderSummary(mode, { ...flag, ...overrides });
      expect(fixture.nativeElement.querySelector('dt').textContent.trim(), source).toBe(header);
      expect(Array.from(summaryRows(fixture.nativeElement).values()), source).toEqual(expected);
      fixture.destroy();
    }
  });

  it('shows five Create v2.1 Change links and reopens the status editor for the saved reason', async () => {
    const fixture = renderSummary(context.CREATE_2_POINT_1, savedFlag, 'Rose Bank');
    const actions: number[] = [];
    const subscription = fixture.componentInstance.changeButtonEmitter.subscribe(action => actions.push(action));
    try {
      const root = fixture.nativeElement as HTMLElement;
      const rows = Array.from(root.querySelectorAll('.govuk-summary-list__row'));
      const statusRow = rows.find(row => row.querySelector('dt').textContent.trim() === 'Status');
      const reasonRow = rows.find(row => row.querySelector('dt').textContent.trim() === 'Reason for change');
      const statusLink = statusRow.querySelector<HTMLAnchorElement>('a.govuk-link');
      const reasonLink = reasonRow.querySelector<HTMLAnchorElement>('a.govuk-link');
      expect(summaryRows(root).get('Reason for change')).toBe('Change of status');
      expect(statusLink.textContent.trim().replace(/\s+/g, ' ')).toBe('Change status');
      expect(reasonLink.textContent.trim().replace(/\s+/g, ' ')).toBe('Change Reason for change');
      expect(root.querySelectorAll('a.govuk-link')).toHaveLength(5);
      await userEvent.click(reasonLink);
      expect(actions).toEqual([step.FLAG_STATUS]);
    } finally {
      subscription.unsubscribe();
      fixture.destroy();
    }
  });

  it('renders and emits the exact Change actions for create and manage flag versions', { timeout: 45_000 }, async () => {
    const cases = [
      { mode: context.CREATE, bilingual: false, expected: [step.FLAG_LOCATION, step.FLAG_TYPE, step.FLAG_COMMENTS] },
      { mode: context.CREATE_EXTERNAL, bilingual: false, expected: [step.FLAG_LOCATION, step.FLAG_TYPE, step.FLAG_COMMENTS] },
      { mode: context.UPDATE, bilingual: false, expected: [step.FLAG_MANAGE_CASE_FLAGS, step.FLAG_UPDATE, step.FLAG_UPDATE] },
      { mode: context.UPDATE_EXTERNAL, bilingual: false, expected: [step.FLAG_MANAGE_CASE_FLAGS, step.FLAG_UPDATE, step.FLAG_UPDATE] },
      {
        mode: context.CREATE_2_POINT_1, bilingual: true,
        detail: { ...sourceFlag, ...savedWelshDetails },
        expected: [step.FLAG_LOCATION, step.FLAG_TYPE, step.FLAG_TYPE, step.FLAG_COMMENTS, step.FLAG_COMMENTS, step.FLAG_STATUS]
      },
      {
        mode: context.UPDATE_2_POINT_1, bilingual: true,
        detail: { ...savedFlag, ...savedWelshDetails, flagUpdateComment: 'Reason for status change' },
        linkNames: [
          'Change party name', 'Change flag type', 'Change other description (Welsh)', 'Change comments',
          'Change comments (Welsh)', 'Change status', 'Change Reason for change'
        ],
        expected: [
          step.FLAG_MANAGE_CASE_FLAGS, step.FLAG_UPDATE, step.FLAG_UPDATE_WELSH_TRANSLATION, step.FLAG_UPDATE,
          step.FLAG_UPDATE_WELSH_TRANSLATION, step.FLAG_UPDATE, step.FLAG_UPDATE
        ]
      }
    ];
    for (const { mode, bilingual, detail, linkNames, expected } of cases) {
      const fixture = renderSummary(mode, detail ?? (bilingual ? flag : { ...flag, otherDescription_cy: '', flagComment_cy: '' }));
      const root = fixture.nativeElement as HTMLElement;
      const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('a.govuk-link'));
      const eventValues: number[] = [];
      const subscription = fixture.componentInstance.changeButtonEmitter.subscribe(value => eventValues.push(value));
      const statusRow = Array.from(root.querySelectorAll('.govuk-summary-list__row'))
        .find(row => row.querySelector('dt').textContent.trim() === 'Status');
      expect(Boolean(statusRow.querySelector('a.govuk-link')), mode).toBe(bilingual);
      if (linkNames) {
        expect(links.map(link => link.textContent.trim().replace(/\s+/g, ' '))).toEqual(linkNames);
      }
      for (const [index, link] of links.entries()) {
        await userEvent.click(link);
        expect(eventValues, mode).toEqual(expected.slice(0, index + 1));
      }
      expect(eventValues, mode).toEqual(expected);
      subscription.unsubscribe();
      fixture.destroy();
    }

    const savedEnglish = renderSummary(context.UPDATE_2_POINT_1, savedFlag, 'Rose Bank');
    const summary = savedEnglish.componentInstance;
    const savedEvents: number[] = [];
    const savedSubscription = summary.changeButtonEmitter.subscribe(value => savedEvents.push(value));
    try {
      const root = savedEnglish.nativeElement as HTMLElement;
      expect(summaryRows(root).get('Reason for change')).toBe('Change of status');
      const savedLinks = Array.from(root.querySelectorAll<HTMLAnchorElement>('a.govuk-link'));
      expect(savedLinks.map(link => link.textContent.trim().replace(/\s+/g, ' '))).toEqual([
        'Change party name', 'Change flag type', 'Change comments', 'Change status', 'Change Reason for change'
      ]);
      await userEvent.click(savedLinks[3]);
      expect(savedEvents).toEqual([step.FLAG_UPDATE]);
    } finally {
      savedSubscription.unsubscribe();
      savedEnglish.destroy();
    }
  });
});
