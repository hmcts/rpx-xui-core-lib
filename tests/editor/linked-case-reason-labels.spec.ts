import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  LinkCasesFromReasonValuePipe,
  LinkCasesReasonValuePipe,
  LinkedCasesService
} from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';

@Component({
  selector: 'app-linked-case-reason-label-host',
  template: `
    <span data-testid="outgoing-label">{{ outgoing | ccdLinkCasesReasonValue }}</span>
    <span data-testid="incoming-label">{{ incoming | ccdLinkCasesFromReasonValue }}</span>
  `,
  standalone: false
})
class LinkedCaseReasonLabelHost {
  outgoing = { Reason: 'CLR002' };
  incoming = { reasonCode: 'CLR002' };
}

describe('Linked case reason label rendering migration contract', () => {
  let fixture: ComponentFixture<LinkedCaseReasonLabelHost> | undefined;

  beforeEach(async () => {
    const linkedCasesService = {
      linkCaseReasons: [
        { key: 'CLR002', value_en: 'Bail' },
        { key: 'CLR003', value_en: 'Other' }
      ]
    };

    await TestBed.configureTestingModule({
      declarations: [LinkedCaseReasonLabelHost, LinkCasesReasonValuePipe, LinkCasesFromReasonValuePipe],
      providers: [{ provide: LinkedCasesService, useValue: linkedCasesService }]
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  it('renders the CLR002 outgoing reason as Bail', () => {
    fixture = TestBed.createComponent(LinkedCaseReasonLabelHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-testid="outgoing-label"]')?.textContent?.trim()).toBe('Bail');
  });

  it('renders the CLR002 incoming reason as Bail', () => {
    fixture = TestBed.createComponent(LinkedCaseReasonLabelHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-testid="incoming-label"]')?.textContent?.trim()).toBe('Bail');
  });
});
