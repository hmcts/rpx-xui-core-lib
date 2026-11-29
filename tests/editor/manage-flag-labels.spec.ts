/// <reference types="node" />
import { CommonModule } from '@angular/common';
import { Component, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { ManageCaseFlagsComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/manage-case-flags/manage-case-flags.component';
import { CaseFlagState, FlagsWithFormGroupPath } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/domain';
import { CaseFlagDisplayContextParameter } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { ManageCaseFlagsLabelDisplayPipe } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/pipes/manage-case-flags-label-display.pipe';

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

async function createHost(language: 'en' | 'cy') {
  const getTranslation$ = vi.fn(() => of('Lefel achos &copy;'));
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [ManageFlagsHost, ManageCaseFlagsComponent, ManageCaseFlagsLabelDisplayPipe, TranslateStub],
    providers: [{ provide: RpxTranslationService, useValue: { language, language$: of(language), getTranslation$ } }],
  }).compileComponents();
  const fixture = TestBed.createComponent(ManageFlagsHost);
  if (language === 'cy') fixture.componentInstance.primaryFlags = flags('primary', 'caseFlags');
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement, getTranslation$ };
}

describe('Manage case flags labels and keyboard selection', () => {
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
});
