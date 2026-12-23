import { describe, expect, it } from 'vitest';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { CaseChallengedAccessRequestComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-challenged-access-request/case-challenged-access-request.component';
import { CaseNotifier, CasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform { transform(value: string): string { return value; } }

async function createChallengedAccessFixture(refreshResponse: Observable<unknown> = of({})) {
  const navigate = vi.fn().mockResolvedValue(true);
  const navigateByUrl = vi.fn().mockResolvedValue(true);
  const createRequest = vi.fn(() => of({}));
  const refresh = vi.fn(() => refreshResponse);
  let documentTitle = 'Case details';
  const title = {
    getTitle: vi.fn(() => documentTitle),
    setTitle: vi.fn((value: string) => { documentTitle = value; })
  };
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [CaseChallengedAccessRequestComponent, TranslateStub],
    providers: [FormBuilder,
      { provide: Router, useValue: { navigate, navigateByUrl } },
      { provide: ActivatedRoute, useValue: { snapshot: { params: { cid: 'case-123' } } } },
      { provide: CasesService, useValue: { createChallengedAccessRequest: createRequest } },
      { provide: CaseNotifier, useValue: { fetchAndRefresh: refresh } },
      { provide: Title, useValue: title }],
    schemas: [NO_ERRORS_SCHEMA]
  }).compileComponents();
  const fixture = TestBed.createComponent(CaseChallengedAccessRequestComponent);
  fixture.detectChanges();
  return { fixture, navigate, navigateByUrl, createRequest, refresh, title, currentTitle: () => documentTitle };
}

describe('Challenged access accessibility', () => {
  it('names the conditional reason field and links its validation error', async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [CaseChallengedAccessRequestComponent, TranslateStub],
      providers: [FormBuilder, { provide: Router, useValue: {} }, { provide: ActivatedRoute, useValue: {} },
        { provide: CasesService, useValue: {} }, { provide: CaseNotifier, useValue: {} },
        { provide: Title, useValue: { getTitle: () => 'Case', setTitle: () => {} } }],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    const fixture = TestBed.createComponent(CaseChallengedAccessRequestComponent);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    fixture.componentInstance.formGroup.get('radioSelected').setValue(fixture.componentInstance.accessReasons[3].reason);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#other-reason') as HTMLTextAreaElement;
    expect(input).not.toBeNull();
    expect(input.getAttribute('aria-labelledby')).toBe('reason-3-label');
    expect(fixture.nativeElement.querySelector('#reason-3-label').textContent.trim()).toBe('Other reason');
    fixture.componentInstance.submitted = true;
    fixture.componentInstance.errorMessage = { title: 'Error', description: 'Enter a reason', fieldId: 'other-reason' };
    fixture.componentInstance.formGroup.get('otherReason').setErrors({ required: true });
    fixture.changeDetectorRef.markForCheck();
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(input.getAttribute('aria-describedby')).toContain('other-reason-error-message');
    fixture.destroy();
  });

  it('reports an unselected reason, adds the page title error prefix and restores it when selection changes', async () => {
    const { fixture, createRequest, currentTitle } = await createChallengedAccessFixture();
    const component = fixture.componentInstance;

    component.onSubmit();

    expect(component.errorMessage).toEqual({ title: 'There is a problem', description: 'Select a reason', fieldId: 'reason-0' });
    expect(currentTitle()).toBe('Error: Case details');
    expect(createRequest).not.toHaveBeenCalled();

    component.formGroup.get('caseReference').setValue('C123');
    component.formGroup.get('otherReason').setValue('Old reason');
    component.onChange();

    expect(component.formGroup.getRawValue()).toEqual({ radioSelected: null, caseReference: '', otherReason: '' });
    expect(currentTitle()).toBe('Case details');
    fixture.destroy();
  });

  it('requires a nonblank case reference only for requests linked to the current case', async () => {
    const { fixture, createRequest } = await createChallengedAccessFixture();
    const component = fixture.componentInstance;
    component.formGroup.get('radioSelected').setValue(component.accessReasons[0].reason);
    component.formGroup.get('caseReference').setValue('   ');
    component.formGroup.get('caseReference').updateValueAndValidity();
    component.onSubmit();

    expect(component.errorMessage).toEqual({ title: 'There is a problem', description: 'Enter a case reference', fieldId: 'case-reference' });
    expect(createRequest).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('requires a nonblank explanation only when Other is selected', async () => {
    const { fixture, createRequest } = await createChallengedAccessFixture();
    const component = fixture.componentInstance;
    component.formGroup.get('radioSelected').setValue(component.accessReasons[3].reason);
    component.formGroup.get('otherReason').setValue('  ');
    component.formGroup.get('otherReason').updateValueAndValidity();
    component.onSubmit();

    expect(component.errorMessage).toEqual({ title: 'There is a problem', description: 'Enter a reason', fieldId: 'other-reason' });
    expect(createRequest).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('submits the selected reason with only its applicable conditional value and refreshes before success navigation', async () => {
    const refreshResponse = new Subject<unknown>();
    const { fixture, createRequest, refresh, navigate } = await createChallengedAccessFixture(refreshResponse);
    const component = fixture.componentInstance;
    component.formGroup.get('radioSelected').setValue(component.accessReasons[3].reason);
    component.formGroup.get('otherReason').setValue('For the linked proceedings');
    component.formGroup.get('otherReason').updateValueAndValidity();

    component.onSubmit();

    expect(createRequest).toHaveBeenCalledWith('case-123', {
      reason: 3, caseReference: null, otherReason: 'For the linked proceedings'
    });
    expect(refresh).toHaveBeenCalledWith('case-123');
    expect(navigate).not.toHaveBeenCalled();
    refreshResponse.next({});
    expect(navigate).toHaveBeenCalledWith(['success'], { relativeTo: component['route'] });
    fixture.destroy();
  });

  it('cancels challenged access by returning to My Work', async () => {
    const { fixture, navigateByUrl } = await createChallengedAccessFixture();

    fixture.componentInstance.onCancel();

    expect(navigateByUrl).toHaveBeenCalledWith('/work/my-work/list');
    fixture.destroy();
  });
});
