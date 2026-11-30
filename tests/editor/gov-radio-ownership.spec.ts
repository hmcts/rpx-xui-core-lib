import { afterEach, describe, expect, it } from 'vitest';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { of } from 'rxjs';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { GovRadioModule } from '../../projects/core-lib/ui/gov-radio/gov-radio.module';

export const registered = true;

function literalGroup(control: FormControl) {
  const group = new FormGroup<Record<string, FormControl>>({});
  group.addControl('literal.answer', control);
  return group;
}

@Component({ imports: [GovRadioModule], template: `
@if (visible) {
  <xuilib-gov-radio [group]="group" [config]="yes" />
  <xuilib-gov-radio [group]="group" [config]="no" />
}
<xuilib-gov-radio [group]="other" [config]="otherYes" />` })
class RadioOwnerHost {
  visible = true;
  group = literalGroup(new FormControl('no'));
  other = literalGroup(new FormControl(''));
  yes = { id: 'unused', focusOn: 'owner-yes', name: 'literal.answer', value: 'yes', label: 'Owner yes' };
  no = { id: 'unused', focusOn: 'owner-no', name: 'literal.answer', value: 'no', label: 'Owner no' };
  otherYes = { id: 'unused', focusOn: 'other-yes', name: 'literal.answer', value: 'yes', label: 'Other yes' };
}

async function mount() {
  await TestBed.configureTestingModule({ imports: [RadioOwnerHost], providers: [{ provide: RpxTranslationService, useValue: { getTranslation$: (value: string) => of(value) } }] }).compileComponents();
  const fixture = TestBed.createComponent(RadioOwnerHost);
  fixture.changeDetectorRef.markForCheck();
  fixture.detectChanges();
  return fixture;
}
const radio = (root: HTMLElement, id: string) => root.querySelector<HTMLInputElement>(`#${id}`)!;

describe('GOV radio control ownership', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('shares a nonempty native name only across options bound to the same literal-key control', async () => {
    const fixture = await mount();
    const element = fixture.nativeElement as HTMLElement;
    const yes = radio(element, 'owner-yes');
    const no = radio(element, 'owner-no');
    const other = radio(element, 'other-yes');
    expect(yes.name).not.toBe('');
    expect(yes.name).toBe(no.name);
    expect(other.name).not.toBe(yes.name);
    expect(no.checked).toBe(true);
    yes.click();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.componentInstance.group.controls['literal.answer'].value).toBe('yes');
    expect(fixture.componentInstance.other.controls['literal.answer'].value).toBe('');
    expect(other.checked).toBe(false);
    expect(fixture.componentInstance.yes.name).toBe('literal.answer');
    expect(element.querySelector('label[for="owner-yes"]')).not.toBeNull();
    fixture.componentInstance.group.controls['literal.answer'].setValue('no');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(no.checked).toBe(true);
    expect(yes.checked).toBe(false);
    expect(yes.name).toBe(no.name);
  });

  it('switches the name when the bound control is replaced and preserves each control value', async () => {
    const fixture = await mount();
    const element = fixture.nativeElement as HTMLElement;
    const previous = fixture.componentInstance.group.controls['literal.answer'];
    const oldName = radio(element, 'owner-yes').name;
    const focused = radio(element, 'owner-no');
    focused.focus();
    expect(document.activeElement).toBe(focused);
    const replacement = new FormControl('yes');
    fixture.componentInstance.group.setControl('literal.answer', replacement);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(radio(element, 'owner-no')).toBe(focused);
    expect(document.activeElement).toBe(focused);
    expect(radio(element, 'owner-yes').name).not.toBe(oldName);
    expect(radio(element, 'owner-yes').name).toBe(radio(element, 'owner-no').name);
    expect(radio(element, 'owner-yes').checked).toBe(true);
    radio(element, 'owner-no').click();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(replacement.value).toBe('no');
    expect(previous.value).toBe('no');
    previous.setValue('yes');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(replacement.value).toBe('no');
    expect(radio(element, 'owner-no').checked).toBe(true);
    const disabled = new FormControl({ value: 'yes', disabled: true });
    fixture.componentInstance.group = literalGroup(disabled);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(radio(element, 'owner-no')).toBe(focused);
    expect(radio(element, 'owner-yes').checked).toBe(true);
    expect(radio(element, 'owner-no').checked).toBe(false);
    expect(radio(element, 'owner-yes').disabled).toBe(true);
    expect(radio(element, 'owner-no').disabled).toBe(true);
    expect(replacement.value).toBe('no');
  });

  it('retains the control name and selection when its option views are destroyed and recreated', async () => {
    const fixture = await mount();
    const element = fixture.nativeElement as HTMLElement;
    const name = radio(element, 'owner-yes').name;
    fixture.componentInstance.visible = false;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(element.querySelector('#owner-yes')).toBeNull();
    fixture.componentInstance.group.controls['literal.answer'].setValue('yes');
    fixture.componentInstance.visible = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(radio(element, 'owner-yes').name).toBe(name);
    expect(radio(element, 'owner-yes').checked).toBe(true);
    radio(element, 'other-yes').click();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.componentInstance.other.controls['literal.answer'].value).toBe('yes');
    expect(radio(element, 'owner-yes').checked).toBe(true);
  });
});
