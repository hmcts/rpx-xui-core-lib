import { CommonModule } from '@angular/common';
import { Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { ErrorMessageComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/error-message/error-message.component';
import { CaseReviewSpecificAccessRequestComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-review-specific-access-request/case-review-specific-access-request.component';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform { transform(value: string): string { return value; } }

const route = { snapshot: { data: { case: { case_id: '123' } } } };
let router: Router;

describe('Specific access review accessibility', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, RouterTestingModule],
      declarations: [CaseReviewSpecificAccessRequestComponent, ErrorMessageComponent, TranslateStub],
      providers: [
        FormBuilder,
        { provide: ActivatedRoute, useValue: route },
        { provide: AbstractAppConfig, useValue: { getAccessManagementRequestReviewMockModel: () => ({ active: true, details: { caseName: 'Example', caseReference: '123', dateSubmitted: '2026-01-01', requestFrom: 'User', reasonForCaseAccess: 'Other' } }) } }
      ]
    }).compileComponents();
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate');
    vi.spyOn(router, 'navigateByUrl');
  });

  afterEach(() => TestBed.resetTestingModule());

  it('labels the page and radio group with direct legends and retains validation', () => {
    const fixture = TestBed.createComponent(CaseReviewSpecificAccessRequestComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const fieldsets = root.querySelectorAll('fieldset');
    expect(fieldsets.length).toBe(2);
    expect(fieldsets[0].querySelector(':scope > legend')?.textContent?.trim()).toBe('Review specific access request');
    expect(fieldsets[1].querySelector(':scope > legend')?.textContent?.trim()).toBe('What do you want to do with this request?');
    expect(fieldsets[0].hasAttribute('aria-describedby')).toBe(false);
    const radios = root.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios.length).toBe(3);
    expect(Array.from(radios, radio => radio.labels?.[0]?.textContent.trim())).toEqual(['Approve request', 'Reject request', 'Request more information']);

    root.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.formGroup.invalid).toBe(true);
    expect(root.querySelector('.govuk-error-summary__list')?.textContent?.trim()).toContain('Select an option');
    expect(root.querySelector('.govuk-error-summary__title')?.textContent?.trim()).toBe('There is a problem');
    expect(root.querySelector('#error-message')?.textContent?.trim()).toBe('Select an option');
    expect(radios[0].getAttribute('aria-describedby')).toBe('error-message');

    radios[0].click();
    root.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.formGroup.valid).toBe(true);
    expect(fixture.componentInstance.formGroup.get('radioSelected').value).toBe('Approve request');
    expect(root.querySelector('.govuk-error-summary__list')).toBeNull();
    expect(root.querySelector('.govuk-error-summary__title')).toBeNull();
    expect(root.querySelector('#error-message')).toBeNull();
    expect(radios[0].getAttribute('aria-describedby')).toBeNull();
    fixture.destroy();
  });

  it('returns to My work when the review request is cancelled', () => {
    const fixture = TestBed.createComponent(CaseReviewSpecificAccessRequestComponent);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a.govuk-body')?.click();

    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/work/my-work/list');
    fixture.destroy();
  });

  it('routes a rejected review to the rejected page after selecting Reject request', () => {
    const fixture = TestBed.createComponent(CaseReviewSpecificAccessRequestComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLInputElement>('#reason-1')?.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['rejected'], { relativeTo: route });
    fixture.destroy();
  });
});
