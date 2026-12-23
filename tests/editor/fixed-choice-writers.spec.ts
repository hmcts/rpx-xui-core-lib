import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, Input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  FieldLabelPipe, FieldWriteComponent, FirstErrorPipe, PaletteService,
  WriteFixedRadioListFieldComponent, WriteMultiSelectListFieldComponent, WriteYesNoFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldTypeSanitiser, FormValueService, PALETTE_REGISTRY, YesNoService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslatePipe, RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { of } from 'rxjs';

export const registered = true;

type ChoiceType = 'YesOrNo' | 'FixedRadioList' | 'MultiSelectList';
const options = () => [{ code: 'a', label: 'Alpha' }, { code: 'b', label: 'Beta' }, { code: '0', label: 'Zero' }];
function field(type: ChoiceType, id: string, label: string, value: unknown, mandatory = true): CaseField {
  return Object.assign(new CaseField(), { id, label, value, display_context: mandatory ? 'MANDATORY' : 'OPTIONAL',
    field_type: { id: type, type, fixed_list_items: options() } });
}

@Component({ standalone: false, providers: [RpxTranslatePipe], template: `
  <form [formGroup]="form">
    <ng-container *ngIf="showScalars">
      <ccd-field-write [caseField]="answer" [caseFields]="fields" [formGroup]="form" idPrefix="primary_" />
      <ccd-field-write [caseField]="decision" [caseFields]="fields" [formGroup]="form" idPrefix="primary_" />
    </ng-container>
    <ccd-field-write [caseField]="choices" [caseFields]="fields" [formGroup]="form" idPrefix="primary_" />
  </form>
  <form [formGroup]="other">
    <ccd-field-write [caseField]="otherAnswer" [caseFields]="otherFields" [formGroup]="other" idPrefix="other_" />
    <ccd-field-write [caseField]="otherDecision" [caseFields]="otherFields" [formGroup]="other" idPrefix="other_" />
    <ccd-field-write [caseField]="otherChoices" [caseFields]="otherFields" [formGroup]="other" idPrefix="other_" />
  </form>
` })
class FixedChoiceHost {
  @Input() showScalars = true;
  answer = field('YesOrNo', 'answer', 'Answer', false);
  decision = field('FixedRadioList', 'decision', 'Decision', 'a');
  choices = field('MultiSelectList', 'choices', 'Choices', ['a']);
  otherAnswer = field('YesOrNo', 'answer', 'Other answer', true);
  otherDecision = field('FixedRadioList', 'decision', 'Other decision', 'b');
  otherChoices = field('MultiSelectList', 'choices', 'Other choices', ['b']);
  fields = [this.answer, this.decision, this.choices];
  otherFields = [this.otherAnswer, this.otherDecision, this.otherChoices];
  form = new FormGroup<Record<string, AbstractControl>>({ safe: new FormControl('Cadw’r testun') });
  other = new FormGroup<Record<string, AbstractControl>>({ safe: new FormControl('Other form') });
}

async function render(fixture: ComponentFixture<FixedChoiceHost>): Promise<void> {
  fixture.changeDetectorRef.markForCheck();
  for (const component of [FieldWriteComponent, WriteMultiSelectListFieldComponent]) {
    for (const child of fixture.debugElement.queryAll(By.directive(component))) {
      child.injector.get(ChangeDetectorRef).markForCheck();
    }
  }
  fixture.detectChanges();
  await fixture.whenStable();
}
async function mount(configure: (host: FixedChoiceHost) => void = () => {}) {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, RpxTranslationPipeModule],
    declarations: [FixedChoiceHost, FieldWriteComponent, WriteYesNoFieldComponent,
      WriteFixedRadioListFieldComponent, WriteMultiSelectListFieldComponent, FieldLabelPipe, FirstErrorPipe],
    providers: [PaletteService, YesNoService, { provide: PALETTE_REGISTRY, useValue: PaletteService },
      { provide: RpxTranslationService, useValue: {
        getTranslation$: (value: string) => of(value),
        getTranslationWithYesOrNo$: (_label: string, value: string) => of(value),
        getTranslationWithReplacements$: (value: string, replacements: Record<string, string>) =>
          of(value.replace('%FIELDLABEL%', replacements.FIELDLABEL))
      } }]
  }).compileComponents();
  const fixture = TestBed.createComponent(FixedChoiceHost);
  configure(fixture.componentInstance);
  await render(fixture);
  return fixture;
}
function input(fixture: ComponentFixture<FixedChoiceHost>, id: string): HTMLInputElement {
  return (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`#${id}`)!;
}
async function click(fixture: ComponentFixture<FixedChoiceHost>, id: string): Promise<void> {
  input(fixture, id).click();
  await render(fixture);
}
function payload(fixture: ComponentFixture<FixedChoiceHost>, other = false): object {
  const host = fixture.componentInstance;
  const serializer = new FormValueService(new FieldTypeSanitiser());
  const data = serializer.sanitise(structuredClone((other ? host.other : host.form).getRawValue()));
  serializer.clearNonCaseFields(data, [...(other ? host.otherFields : host.fields), Object.assign(new CaseField(), { id: 'safe' })]);
  return data;
}
function expected(answer: unknown = 'No', decision: unknown = 'a', choices: unknown[] = ['a'], safe = 'Cadw’r testun') {
  return { safe, answer, decision, choices };
}

describe('Fixed-choice writer editing contracts', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('normalizes a required false answer to a selected valid No without dropping the submitted negative answer', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    expect(input(fixture, 'primary_answer_No').checked).toBe(true);
    expect(input(fixture, 'primary_answer_No').type).toBe('radio');
    const answerWriter = fixture.debugElement.queryAll(By.directive(WriteYesNoFieldComponent))
      .find(node => node.componentInstance.formGroup === host.form)!.componentInstance;
    expect(answerWriter.yesNoControl).toBe(host.form.controls.answer);
    expect(input(fixture, 'primary_answer_Yes').checked).toBe(false);
    expect(host.form.controls.answer.value).toBe('No');
    expect(host.form.valid).toBe(true);
    expect(payload(fixture)).toEqual(expected());
    expect(input(fixture, 'other_answer_Yes').checked).toBe(true);
    await click(fixture, 'primary_answer_Yes');
    expect(payload(fixture)).toEqual(expected('Yes'));
    expect(payload(fixture, true)).toEqual(expected('Yes', 'b', ['b'], 'Other form'));
  });

  it('retains case-insensitive yes and no string normalization through the actual palette and form', async () => {
    const fixture = await mount(host => { host.answer.value = 'n'; host.otherAnswer.value = 'yEs'; });
    expect(input(fixture, 'primary_answer_No').checked).toBe(true);
    expect(input(fixture, 'other_answer_Yes').checked).toBe(true);
    expect(payload(fixture)).toEqual(expected());
    expect(payload(fixture, true)).toEqual(expected('Yes', 'b', ['b'], 'Other form'));
  });

  it('keeps unknown YesNo normalization distinct from an unmatched fixed radio code retained in the payload', async () => {
    const fixture = await mount(host => { host.answer.value = 'not-an-answer'; host.decision.value = 'legacy-code'; });
    const host = fixture.componentInstance;
    expect(host.form.controls.answer.value).toBeNull();
    expect(host.form.controls.answer.hasError('required')).toBe(true);
    expect(host.form.controls.decision.value).toBe('legacy-code');
    expect(host.form.controls.decision.valid).toBe(true);
    const radios = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('#primary_answer input, #primary_decision input'));
    expect(radios).toHaveLength(5);
    expect(radios.every(element => !element.checked)).toBe(true);
    expect(payload(fixture)).toEqual(expected(null, 'legacy-code'));
  });

  it('distinguishes a missing required answer from an optional empty answer and clears feedback after a real negative selection', async () => {
    const fixture = await mount(host => {
      host.answer.value = null;
      host.otherAnswer.value = null;
      host.otherAnswer.display_context = 'OPTIONAL';
    });
    const host = fixture.componentInstance;
    host.form.controls.answer.markAsTouched();
    await render(fixture);
    expect(host.form.invalid).toBe(true);
    expect(host.other.valid).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('#primary_answer .error-message')?.textContent).toContain('Answer is required');
    expect((fixture.nativeElement as HTMLElement).querySelector('#other_answer .error-message')).toBeNull();
    await click(fixture, 'primary_answer_No');
    expect(host.form.valid).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('#primary_answer .error-message')).toBeNull();
    expect(payload(fixture)).toEqual(expected());
    expect(payload(fixture, true)).toEqual(expected(null, 'b', ['b'], 'Other form'));
  });

  it('binds real fixed-radio choices and label identities only to their own form even when option codes overlap', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const radios = Array.from(root.querySelectorAll<HTMLInputElement>('#primary_decision input, #other_decision input'));
    expect(host.form.controls.decision.value).toBe('a');
    expect(input(fixture, 'primary_decision-a').checked).toBe(true);
    expect(new Set(radios.map(element => element.id)).size).toBe(6);
    for (const radio of radios) expect(root.querySelectorAll(`label[for="${radio.id}"]`)).toHaveLength(1);
    await click(fixture, 'primary_decision-0');
    expect(input(fixture, 'primary_decision-0').checked).toBe(true);
    expect(payload(fixture)).toEqual(expected('No', '0'));
    expect(payload(fixture, true)).toEqual(expected('Yes', 'b', ['b'], 'Other form'));
    await click(fixture, 'other_decision-a');
    expect(input(fixture, 'primary_decision-0').checked).toBe(true);
    expect(payload(fixture, true)).toEqual(expected('Yes', 'a', ['b'], 'Other form'));
  });

  it('keeps a missing fixed-radio value invalid while preserving a supported zero code in the other form', async () => {
    const fixture = await mount(host => { host.decision.value = undefined; host.otherDecision.value = '0'; });
    const host = fixture.componentInstance;
    expect(host.form.controls.decision.value).toBeNull();
    expect(host.form.controls.decision.hasError('required')).toBe(true);
    expect(input(fixture, 'other_decision-0').checked).toBe(true);
    expect(host.other.valid).toBe(true);
    expect(payload(fixture)).toEqual(expected('No', null));
    expect(payload(fixture, true)).toEqual(expected('Yes', '0', ['b'], 'Other form'));
    await click(fixture, 'primary_decision-a');
    expect(host.form.valid).toBe(true);
    expect(payload(fixture)).toEqual(expected());
  });

  it('moves a fixed-radio selection with native arrow keys while preserving another form selection', async () => {
    const fixture = await mount();
    const first = input(fixture, 'primary_decision-a');
    first.focus();
    expect(document.activeElement).toBe(first);
    await userEvent.keyboard('[ArrowRight]');
    await render(fixture);
    expect(input(fixture, 'primary_decision-b').checked).toBe(true);
    expect(payload(fixture)).toEqual(expected('No', 'b'));
    expect(input(fixture, 'other_decision-b').checked).toBe(true);
    expect(payload(fixture, true)).toEqual(expected('Yes', 'b', ['b'], 'Other form'));
  });

  it('validates a mandatory multiselect through actual choose clear and reselect without discarding sibling values', async () => {
    const fixture = await mount(host => { host.choices.value = []; });
    const host = fixture.componentInstance;
    const control = host.form.controls.choices;
    expect(control).toBeInstanceOf(FormArray);
    expect(control.value).toEqual([]);
    expect(control.hasError('required')).toBe(true);
    control.markAsTouched();
    await render(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('#primary_choices .error-message')?.textContent).toContain('Choices is required');
    await click(fixture, 'primary_choices-a');
    expect(control.valid).toBe(true);
    expect(payload(fixture)).toEqual(expected());
    await click(fixture, 'primary_choices-a');
    expect(control.value).toEqual([]);
    expect(control.hasError('required')).toBe(true);
    expect(host.form.invalid).toBe(true);
    expect(payload(fixture)).toEqual(expected('No', 'a', []));
    await click(fixture, 'primary_choices-b');
    expect(host.form.valid).toBe(true);
    expect(payload(fixture)).toEqual(expected('No', 'a', ['b']));
    expect(payload(fixture, true)).toEqual(expected('Yes', 'b', ['b'], 'Other form'));
  });

  it('keeps optional multiselect emptiness valid and preserves click order and the independent owner', async () => {
    const fixture = await mount(host => { host.choices.value = []; host.choices.display_context = 'OPTIONAL'; });
    const host = fixture.componentInstance;
    expect(host.form.controls.choices.valid).toBe(true);
    await click(fixture, 'primary_choices-b');
    await click(fixture, 'primary_choices-a');
    expect(payload(fixture)).toEqual(expected('No', 'a', ['b', 'a']));
    expect(input(fixture, 'other_choices-b').checked).toBe(true);
    expect(input(fixture, 'other_choices-a').checked).toBe(false);
    await click(fixture, 'primary_choices-b');
    await click(fixture, 'primary_choices-a');
    expect(host.form.valid).toBe(true);
    expect(payload(fixture)).toEqual(expected('No', 'a', []));
    expect(payload(fixture, true)).toEqual(expected('Yes', 'b', ['b'], 'Other form'));
  });

  it('restores multiple saved fixed multiselect values in order and renders every declared option', async () => {
    const fixture = await mount(host => { host.choices.value = ['a', '0']; });
    const host = fixture.componentInstance;
    const checkboxes = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('input[type="checkbox"][id^="primary_choices-"]')
    );

    expect(host.form.controls.choices).toBeInstanceOf(FormArray);
    expect(host.form.controls.choices.value).toEqual(['a', '0']);
    expect(checkboxes.map(checkbox => checkbox.value)).toEqual(['a', 'b', '0']);
    expect(checkboxes.map(checkbox => checkbox.checked)).toEqual([true, false, true]);
  });

  it('restores declared checkbox choices while retaining an existing unlisted code instead of silently filtering saved data', async () => {
    const fixture = await mount(host => { host.choices.value = ['legacy-code', 'a']; });
    expect(input(fixture, 'primary_choices-a').checked).toBe(true);
    expect(input(fixture, 'primary_choices-b').checked).toBe(false);
    await click(fixture, 'primary_choices-b');
    await click(fixture, 'primary_choices-a');
    expect(payload(fixture)).toEqual(expected('No', 'a', ['legacy-code', 'b']));
  });

  it('updates scalar views through real control reset and disable reenable without changing submitted siblings', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    host.form.controls.answer.reset('Yes');
    host.form.controls.decision.reset('b');
    await render(fixture);
    expect(input(fixture, 'primary_answer_Yes').checked).toBe(true);
    expect(input(fixture, 'primary_decision-b').checked).toBe(true);
    host.form.controls.answer.disable();
    host.form.controls.decision.disable();
    await render(fixture);
    expect(input(fixture, 'primary_answer_Yes').disabled).toBe(true);
    expect(input(fixture, 'primary_answer_No').disabled).toBe(true);
    expect(input(fixture, 'primary_decision-a').disabled).toBe(true);
    expect(input(fixture, 'primary_decision-b').disabled).toBe(true);
    host.form.controls.answer.enable();
    host.form.controls.decision.enable();
    await render(fixture);
    await click(fixture, 'primary_answer_No');
    await click(fixture, 'primary_decision-0');
    expect(payload(fixture)).toEqual(expected('No', '0'));
    expect(payload(fixture, true)).toEqual(expected('Yes', 'b', ['b'], 'Other form'));
  });

  it('reuses edited scalar controls on real writer remount without overwriting dirty values or the other owner', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    await click(fixture, 'primary_answer_Yes');
    await click(fixture, 'primary_decision-b');
    const answer = host.form.controls.answer;
    const decision = host.form.controls.decision;
    const old = input(fixture, 'primary_decision-b');
    fixture.componentRef.setInput('showScalars', false);
    await render(fixture);
    expect(old.isConnected).toBe(false);
    await click(fixture, 'other_decision-a');
    fixture.componentRef.setInput('showScalars', true);
    await render(fixture);
    expect(host.form.controls.answer).toBe(answer);
    expect(host.form.controls.decision).toBe(decision);
    expect(fixture.debugElement.queryAll(By.directive(WriteYesNoFieldComponent)).find(node => node.componentInstance.formGroup === host.form)!.componentInstance.yesNoControl).toBe(answer);
    expect(fixture.debugElement.queryAll(By.directive(WriteFixedRadioListFieldComponent)).find(node => node.componentInstance.formGroup === host.form)!.componentInstance.fixedRadioListControl).toBe(decision);
    expect(input(fixture, 'primary_answer_Yes').checked).toBe(true);
    expect(input(fixture, 'primary_decision-b').checked).toBe(true);
    expect(payload(fixture)).toEqual(expected('Yes', 'b'));
    expect(payload(fixture, true)).toEqual(expected('Yes', 'a', ['b'], 'Other form'));
  });
});
