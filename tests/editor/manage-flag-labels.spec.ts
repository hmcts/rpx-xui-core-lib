/// <reference types="node" />
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { ManageCaseFlagsComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/manage-case-flags/manage-case-flags.component';
import { CaseFlagState, FlagDetail, FlagDetailDisplayWithFormGroupPath, FlagsWithFormGroupPath } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/domain';
import { CaseFlagDisplayContextParameter } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { ManageCaseFlagsLabelDisplayPipe } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/pipes/manage-case-flags-label-display.pipe';

function labelPipe(language: 'en' | 'cy') {
  const getTranslation$ = vi.fn(() => of('Lefel achos'));
  const translation = { language, language$: of(language), getTranslation$ } as unknown as RpxTranslationService;
  const changeDetector = { markForCheck: vi.fn() } as unknown as ChangeDetectorRef;
  return TestBed.runInInjectionContext(() => new ManageCaseFlagsLabelDisplayPipe(translation, changeDetector));
}

function flagDetail(overrides: Partial<FlagDetail> = {}): FlagDetail {
  return {
    name: 'Flag', dateTimeCreated: '2026-01-01', path: [], hearingRelevant: false,
    flagCode: 'FLAG', status: 'Requested', ...overrides,
  };
}

function flagDisplay(overrides: Partial<FlagDetailDisplayWithFormGroupPath> = {}): FlagDetailDisplayWithFormGroupPath {
  return {
    flagDetailDisplay: { partyName: '', flagDetail: flagDetail(), flagsCaseFieldId: '', visibility: '' },
    pathToFlagsFormGroup: '', ...overrides,
  } as FlagDetailDisplayWithFormGroupPath;
}

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: string): string { return value; }
}

function flags(prefix: string, path = 'party.flags'): FlagsWithFormGroupPath[] {
  return [{
    pathToFlagsFormGroup: path,
    flags: {
      partyName: 'Party &copy;',
      roleOnCase: 'Applicant &#65;',
      details: [{
        id: prefix + '-first', flagCode: 'OTHER', name: 'Other', name_cy: 'Arall', status: 'Requested',
        path: [{ id: 'level', value: 'Level' }, { id: 'category', value: 'Category &copy;' }],
        otherDescription: 'Description &amp;', otherDescription_cy: 'Disgrifiad &copy;', flagComment: 'Keep <em>text</em> &#169;',
      }, {
        id: prefix + '-second', flagCode: 'SECOND', name: 'Second flag', name_cy: 'Ail faner', status: 'Requested',
      }],
    },
  } as unknown as FlagsWithFormGroupPath];
}

@Component({
  standalone: false,
  template: `
    <form>
      <ccd-manage-case-flags #primary data-testid="primary" [formGroup]="primaryForm" [flagsData]="primaryFlags"
        [displayContextParameter]="context" (caseFlagStateEmitter)="state = $event"></ccd-manage-case-flags>
      <button type="button" (click)="primary.onNext()">Continue</button>
      <ccd-manage-case-flags data-testid="secondary" [formGroup]="secondaryForm" [flagsData]="secondaryFlags"
        [displayContextParameter]="context"></ccd-manage-case-flags>
    </form>`,
})
class ManageFlagsHost {
  readonly primaryForm = new FormGroup({});
  readonly secondaryForm = new FormGroup({});
  readonly context = CaseFlagDisplayContextParameter.UPDATE;
  primaryFlags = flags('primary');
  readonly secondaryFlags = flags('secondary');
  state?: CaseFlagState;
}

async function createHost(language: 'en' | 'cy', primaryFlags?: FlagsWithFormGroupPath[]) {
  const getTranslation$ = vi.fn(() => of('Lefel achos &copy;'));
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [ManageFlagsHost, ManageCaseFlagsComponent, ManageCaseFlagsLabelDisplayPipe, TranslateStub],
    providers: [{ provide: RpxTranslationService, useValue: { language, language$: of(language), getTranslation$ } }],
  }).compileComponents();
  const fixture = TestBed.createComponent(ManageFlagsHost);
  if (primaryFlags) fixture.componentInstance.primaryFlags = primaryFlags;
  else if (language === 'cy') fixture.componentInstance.primaryFlags = flags('primary', 'caseFlags');
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement, getTranslation$ };
}

function sourceFlag(kind: 'case' | 'party' | 'child' | 'other'): FlagsWithFormGroupPath[] {
  const child = kind === 'child';
  const other = kind === 'other';
  const detail = other
    ? flagDetail({ id: 'source', name: 'Other', name_cy: 'Arall', flagCode: 'OT0001',
      otherDescription: 'Flag description', otherDescription_cy: 'Flag description - Welsh',
      flagComment: 'Sixth flag', flagComment_cy: 'Sixth flag - Welsh' })
    : child
      ? flagDetail({ id: 'source', name: 'Flag 4', path: [{ value: 'Level 1' }, { value: 'Level 2' }],
        flagComment: 'Fourth flag' })
      : flagDetail({ id: 'source', name: 'Flag 5', name_cy: 'Fflag 5',
        subTypeValue: 'Dummy subtype value', subTypeValue_cy: 'Dummy subtype value - Welsh',
        flagComment: 'Fifth flag', flagComment_cy: 'Fifth flag - Welsh' });
  return [{ pathToFlagsFormGroup: kind === 'case' ? 'caseFlags' : '',
    flags: { partyName: child ? '' : 'Brent Ford', roleOnCase: other ? 'Applicant 1' : undefined,
      flagsCaseFieldId: 'CaseFlag3', details: [detail] },
    caseField: { id: 'CaseFlag3' } } as FlagsWithFormGroupPath];
}

describe('Manage case flags labels and keyboard selection', () => {
  it('retains the Welsh case-level translation and an empty party fallback from the source fixtures', async () => {
    const welsh = labelPipe('cy');
    expect(await firstValueFrom(welsh.getPartyName(flagDisplay({ pathToFlagsFormGroup: 'caseFlags' })))).toBe('Lefel achos');
    expect(await firstValueFrom(welsh.getPartyName(flagDisplay()))).toBe('');
  });

  it.each([
    ['en', 'case', 'Case level - Flag 5, Dummy subtype value (Fifth flag)'],
    ['en', 'party', 'Brent Ford - Flag 5, Dummy subtype value (Fifth flag)'],
    ['en', 'child', ' - Level 2, Flag 4 (Fourth flag)'],
    ['en', 'other', 'Brent Ford (Applicant 1) - Other, Flag description (Sixth flag)'],
    ['cy', 'case', 'Lefel achos &copy; - Fflag 5, Dummy subtype value - Welsh (Fifth flag - Welsh)'],
    ['cy', 'party', 'Brent Ford - Fflag 5, Dummy subtype value - Welsh (Fifth flag - Welsh)'],
    ['cy', 'child', ' - Level 2, Flag 4 (Fourth flag)'],
    ['cy', 'other', 'Brent Ford (Applicant 1) - Arall, Flag description - Welsh (Sixth flag - Welsh)'],
  ] as const)('renders the source %s %s flag label as safe text', async (language, kind, expected) => {
    const { root } = await createHost(language, sourceFlag(kind));
    const label = root.querySelector('[data-testid="primary"] label');
    expect(label).not.toBeNull();
    expect(label.textContent).toBe(expected);
    expect(label.querySelectorAll('span.flag-name-and-description')).toHaveLength(1);
  });

  it('returns null for a null label input', () => {
    expect(labelPipe('en').transform(null)).toBeNull();
    expect(labelPipe('en').transform(undefined)).toBeNull();
  });

  it('selects party names and case roles from the language-specific context', async () => {
    const english = labelPipe('en');
    const welsh = labelPipe('cy');
    expect(await firstValueFrom(english.getPartyName(flagDisplay({ pathToFlagsFormGroup: 'caseFlags' })))).toBe('Case level');
    expect(await firstValueFrom(english.getPartyName(flagDisplay({ flagDetailDisplay: { partyName: 'Applicant', flagDetail: flagDetail(), flagsCaseFieldId: '', visibility: '' } })))).toBe('Applicant');
    expect(await firstValueFrom(english.getPartyName(flagDisplay()))).toBe('');
    expect(await firstValueFrom(welsh.getPartyName(flagDisplay({ pathToFlagsFormGroup: 'caseFlags' })))).toBe('Lefel achos');
    expect(english.getRoleOnCase(flagDisplay({ roleOnCase: 'Applicant' }))).toBe(' (Applicant)');
    expect(english.getRoleOnCase(flagDisplay())).toBe('');
  });

  it('preserves English and Welsh flag name, description and comment fallbacks', () => {
    const english = labelPipe('en');
    const welsh = labelPipe('cy');
    expect(english.getFlagName(flagDetail({ path: [{ value: 'level' }, { value: 'Category' }] }))).toBe('Category');
    expect(english.getFlagName(flagDetail({ name: '', name_cy: 'Welsh name' }))).toBe('Welsh name');
    expect(welsh.getFlagName(flagDetail({ name: 'English name', name_cy: 'Welsh name', subTypeValue: 'English type' }))).toBe('Welsh name, English type');
    expect(english.getFlagDescription(flagDetail({ name: '' }))).toBe('');
    expect(english.getFlagDescription(flagDetail({ name: 'Other', name_cy: 'Arall', otherDescription_cy: 'Fallback description' }))).toBe('Fallback description');
    expect(welsh.getFlagDescription(flagDetail({ name: 'Other', otherDescription: 'Fallback description' }))).toBe('Fallback description');
    expect(welsh.getFlagDescription(flagDetail({ name: 'Other', name_cy: 'Arall', otherDescription: 'Description', otherDescription_cy: 'Disgrifiad' }))).toBe('Disgrifiad');
    expect(english.getFlagDescription(flagDetail({ name: 'Ordinary', subTypeValue: 'Type' }))).toBe('Ordinary, Type');
    expect(welsh.getFlagDescription(flagDetail({ name: 'Ordinary', name_cy: 'Arferol', subTypeValue: 'Type', subTypeValue_cy: 'Math' }))).toBe('Arferol, Math');
    expect(english.getFlagComments(flagDetail({ flagComment_cy: 'Welsh comment' }))).toBe(' (Welsh comment)');
    expect(welsh.getFlagComments(flagDetail({ flagComment: 'English comment', flagComment_cy: 'Sylw Cymraeg' }))).toBe(' (Sylw Cymraeg)');
    expect(english.getFlagComments(flagDetail())).toBe('');
  });

  it('renders English flag text literally while preserving the styled label span', async () => {
    const { root } = await createHost('en');
    const label = root.querySelector('[data-testid="primary"] label');
    expect(label.textContent).toBe('Party &copy; (Applicant &#65;) - Category &copy;, Description &amp; (Keep <em>text</em> &#169;)');
    expect(label.querySelector('span.flag-name-and-description').textContent).toBe('Category &copy;, Description &amp;');
    expect(label.querySelector('em')).toBeNull();
  });

  it('renders the translated case level and Welsh description with the literal fallback comment', async () => {
    const { root, getTranslation$ } = await createHost('cy');
    const label = root.querySelector('[data-testid="primary"] label');
    expect(getTranslation$).toHaveBeenCalledWith('Case level');
    expect(label.textContent).toBe('Lefel achos &copy; (Applicant &#65;) - Category &copy;, Disgrifiad &copy; (Keep <em>text</em> &#169;)');
    expect(label.querySelector('span.flag-name-and-description').textContent).toBe('Category &copy;, Disgrifiad &copy;');
    expect(label.querySelector('em')).toBeNull();
  });

  it('uses one tab stop per radio group and submits the arrow-selected flag independently', async () => {
    const { fixture, root } = await createHost('en');
    const primary = Array.from(root.querySelectorAll<HTMLInputElement>('[data-testid="primary"] input[type="radio"]'));
    const secondary = Array.from(root.querySelectorAll<HTMLInputElement>('[data-testid="secondary"] input[type="radio"]'));
    const continueButton = root.querySelector('button');
    expect(primary).toHaveLength(2);
    expect(secondary).toHaveLength(2);

    primary[0].focus();
    await userEvent.keyboard('[Space]');
    fixture.detectChanges();
    expect(primary.map(input => input.checked)).toEqual([true, false]);
    await userEvent.keyboard('[Tab]');
    expect(document.activeElement).toBe(continueButton);

    primary[0].focus();
    await userEvent.keyboard('[ArrowDown]');
    fixture.detectChanges();
    expect(document.activeElement).toBe(primary[1]);
    expect(primary.map(input => input.checked)).toEqual([false, true]);

    secondary[0].focus();
    await userEvent.keyboard('[Space]');
    fixture.detectChanges();
    expect(secondary.map(input => input.checked)).toEqual([true, false]);
    expect(primary.map(input => input.checked)).toEqual([false, true]);
    const inputs = [...primary, ...secondary];
    expect(new Set(inputs.map(input => input.id)).size).toBe(4);
    for (const input of inputs) {
      expect(input.labels).toHaveLength(1);
      expect(input.labels[0].closest('ccd-manage-case-flags')).toBe(input.closest('ccd-manage-case-flags'));
      expect(input.form).toBe(root.querySelector('form'));
    }

    continueButton.focus();
    await userEvent.keyboard('[Enter]');
    expect(fixture.componentInstance.state?.errorMessages).toEqual([]);
    expect(fixture.componentInstance.state?.selectedFlag?.flagDetailDisplay.flagDetail.id).toBe('primary-second');
  });

  it('keeps the manage-selection validation target programmatically focusable', async () => {
    const { fixture, root } = await createHost('en');
    const component = fixture.debugElement.children[0].children[0].componentInstance as ManageCaseFlagsComponent;
    component.onNext();
    fixture.detectChanges();

    const target = root.querySelector('[data-testid="primary"] #conditional-radios-list') as HTMLDivElement;
    expect(component.errorMessages[0].fieldId).toBe('conditional-radios-list');
    expect(target.getAttribute('tabindex')).toBe('-1');
    target.focus();
    expect(document.activeElement).toBe(target);
    fixture.destroy();
  });
});
