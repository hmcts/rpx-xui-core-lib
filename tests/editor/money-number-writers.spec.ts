import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { userEvent } from 'vitest/browser';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CaseFieldService, FieldWriteComponent, FormValidatorsService, MoneyGbpInputComponent,
  PaletteService, PaletteUtilsModule, WriteMoneyGbpFieldComponent, WriteNumberFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldReadModule, FieldTypeSanitiser, FormValueService, PALETTE_REGISTRY,
  provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;

function field(id: string, label: string, type: 'MoneyGBP' | 'Number', value: string | null): CaseField {
  return Object.assign(new CaseField(), {
    id, label, display_context: 'OPTIONAL', value, field_type: { id: type, type }
  });
}

@Component({ standalone: false, template: `
  <ccd-field-write [caseField]="amount" [formGroup]="form" idPrefix="primary_" />
  <ccd-field-write [caseField]="quantity" [formGroup]="form" idPrefix="primary_" />
  <ccd-field-write [caseField]="otherAmount" [formGroup]="other" idPrefix="other_" />
  <ccd-field-write [caseField]="otherQuantity" [formGroup]="other" idPrefix="other_" />
` })
class MoneyNumberHost {
  amount = field('amount', 'Amount', 'MoneyGBP', '12345');
  quantity = field('quantity', 'Quantity', 'Number', '23');
  otherAmount = field('amount', 'Other amount', 'MoneyGBP', '999');
  otherQuantity = field('quantity', 'Other quantity', 'Number', '7');
  form = new FormGroup<Record<string, AbstractControl>>({ safe: new FormControl('Cadw’r testun') });
  other = new FormGroup<Record<string, AbstractControl>>({ safe: new FormControl('Other form') });
}

const fixtures: ComponentFixture<MoneyNumberHost>[] = [];
const fullSuiteHeavyTestTimeoutMs = 45_000;

async function mount(configure: (host: MoneyNumberHost) => void = () => {}): Promise<ComponentFixture<MoneyNumberHost>> {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, PaletteUtilsModule, FieldReadModule, RpxTranslationPipeModule],
    declarations: [MoneyNumberHost, FieldWriteComponent, WriteMoneyGbpFieldComponent,
      MoneyGbpInputComponent, WriteNumberFieldComponent],
    providers: [provideRouter([]), provideCoreMarkdown(), CaseFieldService, FormValidatorsService, PaletteService,
      { provide: PALETTE_REGISTRY, useValue: PaletteService },
      { provide: RpxTranslationService, useValue: {
        language: 'en', language$: new BehaviorSubject('en'), getTranslation$: (value: string) => of(value),
        getTranslationWithReplacements$: (value: string, replacements: { FIELDLABEL: string }) =>
          of(value.replace('%FIELDLABEL%', replacements.FIELDLABEL))
      } }]
  }).compileComponents();
  const fixture = TestBed.createComponent(MoneyNumberHost);
  fixtures.push(fixture);
  configure(fixture.componentInstance);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

function input(fixture: ComponentFixture<MoneyNumberHost>, id = 'amount', owner = 'primary'): HTMLInputElement {
  return (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`#${owner}_${id}`)!;
}

async function render(fixture: ComponentFixture<MoneyNumberHost>): Promise<void> {
  fixture.changeDetectorRef.markForCheck();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

async function type(fixture: ComponentFixture<MoneyNumberHost>, value: string, id = 'amount', owner = 'primary'): Promise<void> {
  const element = input(fixture, id, owner);
  await userEvent.clear(element);
  await userEvent.type(element, value);
  await render(fixture);
}

function serialise(host: MoneyNumberHost): Record<string, unknown> {
  // CaseEditComponent's submission path also reads raw values, retaining disabled controls.
  return new FormValueService(new FieldTypeSanitiser()).sanitise(structuredClone(host.form.getRawValue())) as Record<string, unknown>;
}

function errors(fixture: ComponentFixture<MoneyNumberHost>, tag: string): string {
  return (fixture.nativeElement as HTMLElement).querySelector(`ccd-write-${tag}-field .error-message`)?.textContent.trim() ?? '';
}

describe('Money and Number real writer contracts', () => {
  afterEach(() => {
    for (const fixture of fixtures.splice(0)) { fixture.destroy(); fixture.nativeElement.remove(); }
    TestBed.resetTestingModule();
  });

  it('restores supported pence and decimal strings through the actual accessor without rewriting the stored model', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    expect(host.form.controls.amount).toBeInstanceOf(FormControl);
    expect(host.form.controls.amount.value).toBe('12345');
    expect(input(fixture).value).toBe('123.45');
    expect(fixture.nativeElement.querySelector('ccd-money-gbp-input')).not.toBeNull();
    for (const [stored, displayed] of [['12345', '123.45'], ['0', '0.00'], ['45', '0.45'], ['123.45', '123.45'], ['-123.45', '-123.45']]) {
      host.form.controls.amount.setValue(stored);
      await render(fixture);
      expect(input(fixture).value).toBe(displayed);
      expect(host.form.controls.amount.value).toBe(stored);
      expect(serialise(host)).toEqual({ safe: 'Cadw’r testun', amount: stored, quantity: '23' });
      expect(host.other.controls.amount.value).toBe('999');
    }
  });

  it('creates a MoneyGBP control from negative saved field metadata and renders its accessor', async () => {
    const fixture = await mount(host => { host.amount.value = '-2500'; });
    const host = fixture.componentInstance;
    expect(host.form.controls.amount).toBeInstanceOf(FormControl);
    expect(host.form.controls.amount.value).toBe('-2500');
    expect(input(fixture).value).toBe('-25.00');
    expect(fixture.nativeElement.querySelector('ccd-money-gbp-input')).not.toBeNull();
    expect(host.other.controls.amount.value).toBe('999');
  });

  it('displays supported small signed pence as the corresponding amount while preserving the exact raw string', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    const observed: { stored: string; displayed: string; amount: number }[] = [];
    for (const stored of ['-1', '-45', '1', '45']) {
      host.form.controls.amount.setValue(stored);
      await render(fixture);
      observed.push({ stored, displayed: input(fixture).value, amount: Number(input(fixture).value) });
      expect(host.form.controls.amount.value).toBe(stored);
      expect(serialise(host).amount).toBe(stored);
      expect(serialise(host).safe).toBe('Cadw’r testun');
    }
    // Small values only: compare every amount without choosing a new leading-zero style.
    expect(observed.map(value => value.amount)).toEqual([-0.01, -0.45, 0.01, 0.45]);
  });

  it('retains large exact string amounts without losing pence to floating point conversion', async () => {
    const fixture = await mount(host => { host.amount.value = '900719925474099312345'; });
    const host = fixture.componentInstance;
    expect(input(fixture).value).toBe('9007199254740993123.45');
    await type(fixture, '9007199254740993123.46');
    expect(host.form.controls.amount.value).toBe('900719925474099312346');
    expect(serialise(host)).toEqual({ safe: 'Cadw’r testun', amount: '900719925474099312346', quantity: '23' });
    expect(input(fixture, 'amount', 'other').value).toBe('9.99');
  }, fullSuiteHeavyTestTimeoutMs);

  it('converts actual money keyup and change events once and keeps a second owner independent', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    await type(fixture, '12.3');
    expect(host.form.controls.amount.value).toBe('1230');
    input(fixture).dispatchEvent(new Event('change', { bubbles: true }));
    await render(fixture);
    expect(host.form.controls.amount.value).toBe('1230');
    expect(serialise(host)).toEqual({ safe: 'Cadw’r testun', amount: '1230', quantity: '23' });
    expect(host.other.getRawValue()).toEqual({ safe: 'Other form', amount: '999', quantity: '7' });
    await type(fixture, '-0.01');
    expect(host.form.controls.amount.value).toBe('-001');
    expect(serialise(host).amount).toBe('-001');
    // Characterize the inherited partial-input policy rather than silently normalize it.
    await type(fixture, '-');
    expect(input(fixture).value).toBe('-');
    expect(host.form.controls.amount.value).toBe('-00');
    expect(host.form.controls.amount.valid).toBe(true);
    expect(serialise(host).amount).toBe('-00');
    expect(host.other.controls.amount.value).toBe('999');
  }, fullSuiteHeavyTestTimeoutMs);

  it('retains invalid money input for real validation and clears feedback after a valid edit', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    await type(fixture, 'bad');
    expect(host.form.controls.amount.value).toBe('bad');
    expect(host.form.controls.amount.hasError('pattern')).toBe(true);
    expect(host.form.invalid).toBe(true);
    expect(errors(fixture, 'money-gbp')).toBe('The data entered is not valid for Amount');
    expect(serialise(host).amount).toBe('bad');
    await type(fixture, '3.25');
    expect(host.form.controls.amount.value).toBe('325');
    expect(host.form.valid).toBe(true);
    expect(errors(fixture, 'money-gbp')).toBe('');
    expect(serialise(host).safe).toBe('Cadw’r testun');
  });

  it('marks an empty mandatory money control touched on actual blur so its existing required feedback is visible', async () => {
    const fixture = await mount(host => { host.amount.value = null; host.amount.display_context = 'MANDATORY'; });
    const control = fixture.componentInstance.form.controls.amount;
    expect(control.invalid).toBe(true);
    expect(control.touched).toBe(false);
    input(fixture).focus();
    input(fixture).blur();
    await render(fixture);
    expect(control.touched).toBe(true);
    expect(errors(fixture, 'money-gbp')).toBe('The data entered is not valid for Amount');
    expect(control.value).toBeNull();
    expect(serialise(fixture.componentInstance).safe).toBe('Cadw’r testun');
  });

  it('clears a populated optional money view when its parent resets to null, undefined or empty string without changing sibling data', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    const emptyValues: (null | undefined | '')[] = [null, undefined, ''];
    for (const empty of emptyValues) {
      host.form.controls.amount.setValue('12345');
      await render(fixture);
      expect(input(fixture).value).toBe('123.45');
      if (empty === null) host.form.controls.amount.reset(null);
      else host.form.controls.amount.setValue(empty);
      await render(fixture);
      expect(input(fixture).value).toBe('');
      expect(host.form.controls.amount.value).toBe(empty);
      expect(host.form.controls.amount.valid).toBe(true);
      expect(serialise(host)).toEqual({ safe: 'Cadw’r testun', amount: empty, quantity: '23' });
      expect(input(fixture, 'amount', 'other').value).toBe('9.99');
    }
  });

  it('reflects parent money disable and re-enable while retaining the accepted raw submission value', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    host.form.controls.amount.disable();
    await render(fixture);
    expect(input(fixture).disabled).toBe(true);
    expect(host.form.value).not.toHaveProperty('amount');
    expect(serialise(host)).toEqual({ safe: 'Cadw’r testun', amount: '12345', quantity: '23' });
    host.form.controls.amount.enable();
    await render(fixture);
    expect(input(fixture).disabled).toBe(false);
    await type(fixture, '4.50');
    expect(host.form.controls.amount.value).toBe('450');
    expect(host.other.controls.amount.value).toBe('999');
    expect(host.form.valid).toBe(true);
  }, fullSuiteHeavyTestTimeoutMs);

  it('uses the existing money control and its current value rather than replacing it with metadata', async () => {
    const existing = new FormControl('450');
    const fixture = await mount(host => { host.form.addControl('amount', existing); });
    const host = fixture.componentInstance;
    expect(host.form.controls.amount).toBe(existing);
    expect(input(fixture).value).toBe('4.50');
    await type(fixture, '5.01');
    expect(existing.value).toBe('501');
    expect(serialise(host)).toEqual({ safe: 'Cadw’r testun', amount: '501', quantity: '23' });
  }, fullSuiteHeavyTestTimeoutMs);

  it('edits and validates the real Number text input without rounding or rewriting valid strings', async () => {
    const fixture = await mount();
    const host = fixture.componentInstance;
    expect(input(fixture, 'quantity').type).toBe('text');
    expect(input(fixture, 'quantity').getAttribute('inputmode')).toBe('decimal');
    const nativePattern = new RegExp(input(fixture, 'quantity').pattern, 'v');
    for (const accepted of ['0', '-3.5', '+2', '001.20', '900719925474099312345']) expect(nativePattern.test(accepted)).toBe(true);
    for (const rejected of ['bad', '1e3', '1.', '.5', '--2']) expect(nativePattern.test(rejected)).toBe(false);
    await type(fixture, '001.20', 'quantity');
    expect(host.form.controls.quantity.value).toBe('001.20');
    expect(host.form.controls.quantity.valid).toBe(true);
    expect(serialise(host).quantity).toBe('001.20');
    await type(fixture, 'bad', 'quantity');
    expect(host.form.controls.quantity.value).toBe('bad');
    expect(host.form.controls.quantity.invalid).toBe(true);
    expect(input(fixture, 'quantity').validity.patternMismatch).toBe(true);
    expect(errors(fixture, 'number')).toBe('The data entered is not valid for Quantity');
    await type(fixture, '900719925474099312345', 'quantity');
    expect(host.form.controls.quantity.valid).toBe(true);
    expect(serialise(host)).toEqual({ safe: 'Cadw’r testun', amount: '12345', quantity: '900719925474099312345' });
    expect(host.other.controls.quantity.value).toBe('7');
  }, fullSuiteHeavyTestTimeoutMs);

  it('keeps a required Number empty until a valid zero string is entered', async () => {
    const fixture = await mount(host => { host.quantity.value = null; host.quantity.display_context = 'MANDATORY'; });
    const host = fixture.componentInstance;
    expect(host.form.controls.quantity.hasError('required')).toBe(true);
    await type(fixture, '0', 'quantity');
    expect(host.form.controls.quantity.valid).toBe(true);
    expect(serialise(host)).toEqual({ safe: 'Cadw’r testun', amount: '12345', quantity: '0' });
    await userEvent.clear(input(fixture, 'quantity'));
    await render(fixture);
    expect(host.form.controls.quantity.hasError('required')).toBe(true);
    expect(host.form.invalid).toBe(true);
    expect(serialise(host).safe).toBe('Cadw’r testun');
  });

  it('retains an existing Number control through model writes and disable changes without touching its sibling', async () => {
    const existing = new FormControl('0012');
    const fixture = await mount(host => { host.form.addControl('quantity', existing); });
    const host = fixture.componentInstance;
    expect(host.form.controls.quantity).toBe(existing);
    expect(input(fixture, 'quantity').value).toBe('0012');
    existing.setValue('41'); existing.disable();
    await render(fixture);
    expect(input(fixture, 'quantity').disabled).toBe(true);
    expect(serialise(host).quantity).toBe('41');
    existing.enable();
    await render(fixture);
    expect(input(fixture, 'quantity').disabled).toBe(false);
    expect(input(fixture, 'quantity').value).toBe('41');
    expect(host.other.getRawValue()).toEqual({ safe: 'Other form', amount: '999', quantity: '7' });
  });
});
