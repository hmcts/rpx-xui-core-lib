import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CapitalizeModule } from '@hmcts/rpx-xui-core-lib/ui/capitalize';
import { LetModule } from '@hmcts/rpx-xui-core-lib/ui/let';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

@Component({
  standalone: true,
  imports: [CommonModule, CapitalizeModule, LetModule],
  template: `<button type="button" aria-label="Update let value" (click)="value = 'updated value'">Update let value</button>
    <button type="button" aria-label="Clear let value" (click)="value = null">Clear let value</button>
    <div *xuilibLet="value as alias; let implicit" data-testid="let-view">
      <span data-testid="let-implicit">{{ implicit }}</span>
      <span data-testid="let-alias">{{ alias }}</span>
    </div>
    <span data-testid="capitalize-value">{{ pipeValue | capitalize }}</span>`
})
class LetNullRestorationHost {
  public value: string | null = 'initial value';
  public pipeValue = 'MIXED CASE';
}

describe('CommonLib LetDirective null-restoration parity', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('keeps the rendered view connected while both aliases transition through null and restore', async () => {
    await TestBed.configureTestingModule({ imports: [LetNullRestorationHost] }).compileComponents();
    const fixture = TestBed.createComponent(LetNullRestorationHost);
    fixture.detectChanges();

    const view = fixture.nativeElement.querySelector('[data-testid="let-view"]') as HTMLElement;
    expect(fixture.nativeElement.querySelector('[data-testid="let-implicit"]')?.textContent).toBe('initial value');
    expect(fixture.nativeElement.querySelector('[data-testid="let-alias"]')?.textContent).toBe('initial value');
    expect(fixture.nativeElement.querySelector('[data-testid="capitalize-value"]')?.textContent).toBe('Mixed case');
    expect(view.isConnected).toBe(true);

    await userEvent.click(fixture.nativeElement.querySelector('button[aria-label="Update let value"]') as HTMLButtonElement);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="let-view"]')).toBe(view);
    expect(fixture.nativeElement.querySelector('[data-testid="let-implicit"]')?.textContent).toBe('updated value');
    expect(fixture.nativeElement.querySelector('[data-testid="let-alias"]')?.textContent).toBe('updated value');

    await userEvent.click(fixture.nativeElement.querySelector('button[aria-label="Clear let value"]') as HTMLButtonElement);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="let-view"]')).toBe(view);
    expect(view.isConnected).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="let-implicit"]')?.textContent).toBe('');
    expect(fixture.nativeElement.querySelector('[data-testid="let-alias"]')?.textContent).toBe('');

    await userEvent.click(fixture.nativeElement.querySelector('button[aria-label="Update let value"]') as HTMLButtonElement);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="let-view"]')).toBe(view);
    expect(view.isConnected).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="let-implicit"]')?.textContent).toBe('updated value');
    expect(fixture.nativeElement.querySelector('[data-testid="let-alias"]')?.textContent).toBe('updated value');

    fixture.destroy();
  });
});
