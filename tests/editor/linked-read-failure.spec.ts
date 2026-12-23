import { describe, expect, it, vi } from 'vitest';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { ReadLinkedCasesFieldComponent, LinkedCasesService } from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';
import { AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CommonDataService } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

describe('Linked cases display migration contract', () => {
  it('renders unique retry links for failures in both directions', async () => {
    const requestRefresh = vi.fn();
    const linkedCases = { caseDetails: { case_type: { id: 'type', jurisdiction: { id: 'jurisdiction' } }, case_id: '123' },
      requestRefresh, isServerReasonCodeError: false, serverLinkedApiError: null as { id: string; message: string } | null,
      linkCaseReasons: [] as unknown[] };
    const getRefData = vi.fn(() => of({ list_of_values: [] }));
    await TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [ReadLinkedCasesFieldComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { data: {} } } },
        { provide: LinkedCasesService, useValue: linkedCases },
        { provide: AbstractAppConfig, useValue: { getRDCommonDataApiUrl: () => '/refdata' } },
        { provide: CommonDataService, useValue: { getRefData } }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    const fixture = TestBed.createComponent(ReadLinkedCasesFieldComponent);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    fixture.componentInstance.getFailureLinkedToNotification(true);
    fixture.componentInstance.getFailureLinkedFromNotification(true);
    fixture.componentInstance.isServerJurisdictionError = false;
    fixture.componentInstance.isServerReasonCodeError = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('a.govuk-link'));
    expect(links.length).toBe(2);
    const ids = Array.from(root.querySelectorAll('[id]'), element => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    links.forEach(link => {
      expect(link.textContent.replace(/\s+/g, ' ').trim()).toBe('Reload the Linked cases tab');
    });
    links[0].click();
    expect(requestRefresh).toHaveBeenCalledOnce();
    expect(getRefData).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.isServerLinkedToError).toBe(false);
    expect(fixture.componentInstance.isServerLinkedFromError).toBe(false);
    fixture.destroy();
  });
  it('keeps incoming and outgoing lookup failures separate', () => {
    const component = new ReadLinkedCasesFieldComponent({} as unknown as ConstructorParameters<typeof ReadLinkedCasesFieldComponent>[0], {} as unknown as ConstructorParameters<typeof ReadLinkedCasesFieldComponent>[1], {} as unknown as ConstructorParameters<typeof ReadLinkedCasesFieldComponent>[2], {} as unknown as ConstructorParameters<typeof ReadLinkedCasesFieldComponent>[3]);
    component.getFailureLinkedToNotification(true);
    expect(component.isServerLinkedToError).toBe(true);
    expect(component.isServerLinkedFromError).toBe(false);
    component.getFailureLinkedFromNotification(true);
    expect(component.isServerLinkedFromError).toBe(true);
  });
});
