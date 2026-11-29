/// <reference types="node" />
import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { CaseNotifier, CasesService, CaseSpecificAccessRequestComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: string): string { return value; }
}

describe('Specific access request help', () => {
  it('exposes help to assistive technology only while the keyboard disclosure is open', async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [CaseSpecificAccessRequestComponent, TranslateStub],
      providers: [FormBuilder, { provide: Router, useValue: {} }, { provide: ActivatedRoute, useValue: {} },
        { provide: CasesService, useValue: {} }, { provide: CaseNotifier, useValue: {} }],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    const fixture = TestBed.createComponent(CaseSpecificAccessRequestComponent);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const disclosure = root.querySelector('details');
    const summary = root.querySelector('summary');
    const items = page.elementLocator(disclosure).getByRole('listitem');
    const reason = fixture.componentInstance.formGroup.get('specificReason');
    reason.setValue('A reason already entered');

    expect(disclosure.open).toBe(false);
    expect(items.elements()).toHaveLength(0);
    summary.focus();
    await userEvent.keyboard('[Enter]');
    expect(disclosure.open).toBe(true);
    expect(items.elements().map(item => item.textContent.trim())).toEqual([
      'the case reference of the linked case',
      'how long you require access to this case',
      'any other reasons why you require access'
    ]);
    expect(summary.getAttribute('aria-expanded')).not.toBe('false');

    await userEvent.keyboard('[Space]');
    expect(disclosure.open).toBe(false);
    expect(items.elements()).toHaveLength(0);
    expect(reason.value).toBe('A reason already entered');
    expect(fixture.componentInstance.submitted).toBe(false);
    fixture.destroy();
  });
});
