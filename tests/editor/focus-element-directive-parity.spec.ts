import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FocusElementDirective } from '@hmcts/rpx-xui-core-lib/case/editor-source';

export const registered = true;

@Component({
  template: `
    <input type="text" id="firstName" name="firstName">
    <input type="text" id="lastName" name="lastName" focusElement>
    <input type="text" id="postcode" name="postcode">`,
  standalone: false
})
class FocusElementHostComponent {
}

describe('FocusElementDirective Toolkit parity', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('focuses the annotated host after the initial content setup', async () => {
    await TestBed.configureTestingModule({
      declarations: [FocusElementDirective, FocusElementHostComponent]
    }).compileComponents();

    const fixture: ComponentFixture<FocusElementHostComponent> = TestBed.createComponent(FocusElementHostComponent);
    const inputs = fixture.debugElement.queryAll(By.css('input')).map(element => element.nativeElement as HTMLInputElement);
    const firstFocus = vi.spyOn(inputs[0], 'focus');
    const lastNameFocus = vi.spyOn(inputs[1], 'focus');
    const postcodeFocus = vi.spyOn(inputs[2], 'focus');

    fixture.detectChanges();

    expect(lastNameFocus).toHaveBeenCalledOnce();
    expect(firstFocus).not.toHaveBeenCalled();
    expect(postcodeFocus).not.toHaveBeenCalled();
  });
});
