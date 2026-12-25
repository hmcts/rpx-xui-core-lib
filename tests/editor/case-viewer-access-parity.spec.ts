import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseNotifier, CasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor';
import { CaseChallengedAccessRequestComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-challenged-access-request/case-challenged-access-request.component';
import { CaseSpecificAccessRequestComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-specific-access-request/case-specific-access-request.component';
import { CaseViewComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-view/case-view.component';
import { CaseViewerComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-viewer.component';
import { ErrorMessageComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/error-message/error-message.component';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: string): string { return value; }
}

async function createChallengedAccessFixture() {
  const navigate = vi.fn().mockResolvedValue(true);
  const navigateByUrl = vi.fn().mockResolvedValue(true);
  const createChallengedAccessRequest = vi.fn(() => of({}));
  const fetchAndRefresh = vi.fn(() => of({}));
  let documentTitle = 'Case details';
  const title = {
    getTitle: vi.fn(() => documentTitle),
    setTitle: vi.fn((value: string) => { documentTitle = value; })
  };

  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [CaseChallengedAccessRequestComponent, ErrorMessageComponent, TranslateStub],
    providers: [FormBuilder,
      { provide: Router, useValue: { navigate, navigateByUrl } },
      { provide: ActivatedRoute, useValue: { snapshot: { params: { cid: 'case-123' } } } },
      { provide: CasesService, useValue: { createChallengedAccessRequest } },
      { provide: CaseNotifier, useValue: { fetchAndRefresh } },
      { provide: Title, useValue: title }],
    schemas: [NO_ERRORS_SCHEMA]
  }).compileComponents();

  const fixture = TestBed.createComponent(CaseChallengedAccessRequestComponent);
  fixture.detectChanges();
  return { fixture, navigate, navigateByUrl, createChallengedAccessRequest, fetchAndRefresh, title, currentTitle: () => documentTitle };
}

async function createSpecificAccessFixture() {
  const navigate = vi.fn().mockResolvedValue(true);
  const navigateByUrl = vi.fn().mockResolvedValue(true);
  const createSpecificAccessRequest = vi.fn(() => of({}));
  const fetchAndRefresh = vi.fn(() => of({}));
  let documentTitle = 'Case details';
  const title = {
    getTitle: vi.fn(() => documentTitle),
    setTitle: vi.fn((value: string) => { documentTitle = value; })
  };

  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [CaseSpecificAccessRequestComponent, ErrorMessageComponent, TranslateStub],
    providers: [FormBuilder,
      { provide: Router, useValue: { navigate, navigateByUrl } },
      { provide: ActivatedRoute, useValue: { snapshot: { params: { cid: 'case-123' } } } },
      { provide: CasesService, useValue: { createSpecificAccessRequest } },
      { provide: CaseNotifier, useValue: { fetchAndRefresh } },
      { provide: Title, useValue: title }],
    schemas: [NO_ERRORS_SCHEMA]
  }).compileComponents();

  const fixture = TestBed.createComponent(CaseSpecificAccessRequestComponent);
  fixture.detectChanges();
  return { fixture, navigate, navigateByUrl, createSpecificAccessRequest, fetchAndRefresh, title, currentTitle: () => documentTitle };
}

describe('Case viewer access request source parity', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('CaseViewer source parity reports unloaded state without case details', () => {
    const component = Object.create(CaseViewerComponent.prototype) as CaseViewerComponent;
    component.caseDetails = null;
    expect(component.isDataLoaded()).toBe(false);
  });

  it('CaseViewer source parity preserves the disabled, ordinary-access and multi-value grant decisions', () => {
    for (const { process, granted, expected } of [
      { process: null, granted: null, expected: true },
      { process: 'STANDARD', granted: 'BASIC', expected: true },
      { process: 'CHALLENGED', granted: 'BASIC', expected: false },
      { process: 'CHALLENGED', granted: 'BASIC,CHALLENGED,STANDARD', expected: true }
    ]) {
      const metadataFields = [
        ...(process ? [{ id: '[ACCESS_PROCESS]', value: process }] : []),
        ...(granted ? [{ id: '[ACCESS_GRANTED]', value: granted }] : [])
      ];
      const caseDetails = { tabs: [] as { label: string }[], metadataFields };
      const sort = vi.fn((tabs: unknown[]) => tabs);
      const component = new CaseViewerComponent(
        { snapshot: { data: { case: caseDetails } } } as never,
        { caseView: new Subject() } as never,
        {} as never,
        { sort } as never
      );

      component.ngOnInit();
      expect(component.caseDetails).toBe(caseDetails);
      expect(sort).toHaveBeenCalledExactlyOnceWith(caseDetails.tabs);
      expect(component.hasStandardAccess()).toBe(expected);
      component.ngOnDestroy();
    }
  });

  it('CaseView source parity resolves and announces regular case details', async () => {
    const details = { case_id: 'CASE-1', tabs: [] as unknown[], metadataFields: [] as unknown[] };
    const getCaseViewV2 = vi.fn(() => of(details));
    const announceCase = vi.fn();
    const alert = vi.fn();
    const navigation = new Subject<string>();
    const component = Object.assign(Object.create(CaseViewComponent.prototype), {
      case: 'CASE-1', navigationNotifierService: { navigation }, navigationTriggered: { emit: vi.fn() },
      caseNotifier: { announceCase }, casesService: { getCaseViewV2 }, draftService: { getDraft: vi.fn() },
      alertService: { error: alert }
    }) as CaseViewComponent;

    component.ngOnInit();
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(getCaseViewV2).toHaveBeenCalledExactlyOnceWith('CASE-1');
    expect(announceCase).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ case_id: 'CASE-1' }));
    expect(alert).not.toHaveBeenCalled();
    component.ngOnDestroy();
  });

  it('CaseView source parity resolves and announces draft details', async () => {
    const details = { case_id: 'DRAFT-1', tabs: [] as unknown[], metadataFields: [] as unknown[] };
    const getDraft = vi.fn(() => of(details));
    const announceCase = vi.fn();
    const navigation = new Subject<string>();
    const component = Object.assign(Object.create(CaseViewComponent.prototype), {
      case: 'DRAFT-1', navigationNotifierService: { navigation }, navigationTriggered: { emit: vi.fn() },
      caseNotifier: { announceCase }, casesService: { getCaseViewV2: vi.fn() }, draftService: { getDraft },
      alertService: { error: vi.fn() }
    }) as CaseViewComponent;

    component.ngOnInit();
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(getDraft).toHaveBeenCalledExactlyOnceWith('DRAFT-1');
    expect(announceCase).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ case_id: 'DRAFT-1' }));
    expect(component.isDataLoaded()).toBe(true);
    component.ngOnDestroy();
  });

  it.each([
    ['regular case', 'CASE-2', 'case'],
    ['draft case', 'DRAFT-2', 'draft']
  ] as const)('CaseView source parity does not announce an unavailable %s', async (_kind, id, requestKind) => {
    const failure = Object.assign(new Error('Toolkit supplied error text'), { status: 500 });
    const getCaseViewV2 = vi.fn(() => throwError(() => failure));
    const getDraft = vi.fn(() => throwError(() => failure));
    const announceCase = vi.fn();
    const alert = vi.fn();
    const navigation = new Subject<string>();
    const component = Object.assign(Object.create(CaseViewComponent.prototype), {
      case: id, navigationNotifierService: { navigation }, navigationTriggered: { emit: vi.fn() },
      caseNotifier: { announceCase }, casesService: { getCaseViewV2 }, draftService: { getDraft },
      alertService: { error: alert }
    }) as CaseViewComponent;

    component.ngOnInit();
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(requestKind === 'case' ? getCaseViewV2 : getDraft).toHaveBeenCalledOnce();
    expect(announceCase).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledExactlyOnceWith({ phrase: 'Unable to load case details. Please try again.' });
    component.ngOnDestroy();
  });

  it('Challenged access request source parity renders its banner, heading and hint', async () => {
    const { fixture } = await createChallengedAccessFixture();
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('This case requires challenged access.');
    expect(fixture.nativeElement.querySelector('.govuk-fieldset__heading').textContent).toContain('Why do you need to access this case?');
    expect(fixture.nativeElement.querySelector('.govuk-hint').textContent).toContain('Select a reason.');
    fixture.destroy();
  });

  it('Challenged access request source parity follows its rendered Cancel link', async () => {
    const { fixture, navigateByUrl } = await createChallengedAccessFixture();
    fixture.nativeElement.querySelector('a.govuk-body').click();
    expect(navigateByUrl).toHaveBeenCalledExactlyOnceWith('/work/my-work/list');
    fixture.destroy();
  });

  it('Challenged access request source parity clears selection errors and restores the document title', async () => {
    const { fixture, currentTitle } = await createChallengedAccessFixture();
    const component = fixture.componentInstance;
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();

    expect(component.errorMessage).toEqual({ title: 'There is a problem', description: 'Select a reason', fieldId: 'reason-0' });
    expect(currentTitle()).toBe('Error: Case details');
    expect(component.formGroup.invalid).toBe(true);
    expect(fixture.nativeElement.querySelector('.govuk-error-summary').textContent).toContain('Select a reason');

    fixture.nativeElement.querySelector('#reason-1').click();
    fixture.detectChanges();
    expect(component.formGroup.valid).toBe(true);
    expect(fixture.nativeElement.querySelector('.govuk-error-summary')).toBeNull();
    expect(currentTitle()).toBe('Case details');
    fixture.destroy();
  });

  it('Challenged access request source parity clears conditional values when another reason is selected', async () => {
    const { fixture } = await createChallengedAccessFixture();
    const component = fixture.componentInstance;
    fixture.nativeElement.querySelector('#reason-0').click();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.govuk-error-summary').textContent).toContain('Enter a case reference');

    fixture.nativeElement.querySelector('#reason-1').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.govuk-error-summary')).toBeNull();
    fixture.nativeElement.querySelector('#reason-0').click();
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.govuk-error-summary').textContent).toContain('Enter a case reference');

    const caseReference = fixture.nativeElement.querySelector('#case-reference') as HTMLInputElement;
    caseReference.value = 'CASE-REF';
    caseReference.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.govuk-error-summary')).toBeNull();
    expect(component.formGroup.get('caseReference').value).toBe('CASE-REF');

    fixture.nativeElement.querySelector('#reason-0').click();
    fixture.detectChanges();
    component.formGroup.get('caseReference').setValue('CASE-REF');
    fixture.nativeElement.querySelector('#reason-1').click();
    fixture.detectChanges();
    expect(component.formGroup.get('caseReference').value).toBe('');
    fixture.nativeElement.querySelector('#reason-0').click();
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.govuk-error-summary').textContent).toContain('Enter a case reference');

    fixture.nativeElement.querySelector('#reason-3').click();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.govuk-error-summary').textContent).toContain('Enter a reason');

    fixture.nativeElement.querySelector('#reason-2').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.govuk-error-summary')).toBeNull();
    fixture.nativeElement.querySelector('#reason-3').click();
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.govuk-error-summary').textContent).toContain('Enter a reason');

    const otherReason = fixture.nativeElement.querySelector('#other-reason') as HTMLTextAreaElement;
    otherReason.value = 'Linked proceeding';
    otherReason.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.govuk-error-summary')).toBeNull();
    expect(component.formGroup.get('otherReason').value).toBe('Linked proceeding');

    fixture.nativeElement.querySelector('#reason-3').click();
    fixture.detectChanges();
    component.formGroup.get('otherReason').setValue('Linked proceeding');
    fixture.nativeElement.querySelector('#reason-2').click();
    fixture.detectChanges();
    expect(component.formGroup.get('otherReason').value).toBe('');
    fixture.nativeElement.querySelector('#reason-3').click();
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.govuk-error-summary').textContent).toContain('Enter a reason');
    fixture.destroy();
  });

  it.each([
    ['first', 0, '1111222233334444', null],
    ['second', 1, null, null],
    ['third', 2, null, null],
    ['fourth', 3, null, 'Other reason']
  ] as const)('Challenged access request source parity submits the %s reason with its conditional value', async (_name, index, caseReference, otherReason) => {
    const { fixture, navigate, createChallengedAccessRequest } = await createChallengedAccessFixture();
    const component = fixture.componentInstance;
    fixture.nativeElement.querySelector(`#reason-${index}`).click();
    fixture.detectChanges();
    if (caseReference) {
      component.formGroup.get('caseReference').setValue(caseReference);
    }
    if (otherReason) {
      component.formGroup.get('otherReason').setValue(otherReason);
    }
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();

    expect(createChallengedAccessRequest).toHaveBeenCalledExactlyOnceWith('case-123', {
      reason: index,
      caseReference,
      otherReason
    });
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['success'], { relativeTo: component['route'] });
    fixture.destroy();
  });

  it('Specific access request source parity renders its guidance, help and labelled reason field', async () => {
    const { fixture } = await createSpecificAccessFixture();
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Authorisation is needed to access this case.');
    expect(text).toContain('Help with requesting case access');
    expect(fixture.nativeElement.querySelector('.govuk-fieldset__heading').textContent).toContain('Why do you need to access this case?');
    expect(fixture.nativeElement.querySelector('.govuk-hint').textContent).toContain('Provide a reason.');
    expect(fixture.nativeElement.querySelector('label[for="specific-reason"]')).not.toBeNull();
    fixture.destroy();
  });

  it('Specific access request source parity follows its rendered Cancel link', async () => {
    const { fixture, navigateByUrl } = await createSpecificAccessFixture();
    fixture.nativeElement.querySelector('a.govuk-body').click();
    expect(navigateByUrl).toHaveBeenCalledExactlyOnceWith('/work/my-work/list');
    fixture.destroy();
  });

  it('Specific access request source parity clears required feedback after the reason is entered and submitted', async () => {
    const { fixture, navigate, createSpecificAccessRequest } = await createSpecificAccessFixture();
    const component = fixture.componentInstance;
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect(component.errorMessage).toEqual({ title: 'There is a problem', description: 'Enter a reason', fieldId: 'specific-reason' });
    expect(fixture.nativeElement.querySelector('.govuk-error-summary').textContent).toContain('Enter a reason');

    const reason = fixture.nativeElement.querySelector('#specific-reason') as HTMLTextAreaElement;
    reason.value = 'Access is required for linked proceedings';
    reason.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.govuk-error-summary')).toBeNull();
    expect(createSpecificAccessRequest).toHaveBeenCalledExactlyOnceWith('case-123', {
      specificReason: 'Access is required for linked proceedings'
    });
    expect(component.getSpecificAccessError).toBe(false);
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['success'], { relativeTo: component['route'] });
    fixture.destroy();
  });

  it('Specific access request keeps the valid reason and renders safe feedback when the API errors', async () => {
    const { fixture, navigate, createSpecificAccessRequest, title, currentTitle } = await createSpecificAccessFixture();
    const component = fixture.componentInstance;
    const reason = fixture.nativeElement.querySelector('#specific-reason') as HTMLTextAreaElement;
    const value = 'Access is required for linked proceedings';

    createSpecificAccessRequest.mockImplementation(() => throwError(() => new Error('private upstream detail')));
    reason.value = value;
    reason.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();

    expect(createSpecificAccessRequest).toHaveBeenCalledExactlyOnceWith('case-123', { specificReason: value });
    expect(component.formGroup.valid).toBe(true);
    expect(component.formGroup.get('specificReason').value).toBe(value);
    expect(component.getSpecificAccessError).toBe(true);
    expect(component.errorMessage).toEqual({
      title: 'There is a problem',
      description: 'Sorry, there is a problem with the service; Try again later.',
      fieldId: 'specific-reason'
    });
    expect(fixture.nativeElement.querySelector('.govuk-error-summary')?.textContent).toContain('Sorry, there is a problem with the service; Try again later.');
    expect(fixture.nativeElement.textContent).not.toContain('private upstream detail');
    expect(currentTitle()).toBe('Error: Case details');
    expect(title.setTitle).toHaveBeenCalledExactlyOnceWith('Error: Case details');
    expect(navigate).not.toHaveBeenCalled();
    fixture.destroy();
  });
});
