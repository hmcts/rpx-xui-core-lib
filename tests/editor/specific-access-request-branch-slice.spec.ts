import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseNotifier, CasesService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseSpecificAccessRequestComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-specific-access-request/case-specific-access-request.component';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: string): string { return value; }
}

async function setup(options: {
  create?: Observable<unknown>;
  refresh?: Observable<unknown>;
} = {}) {
  const navigate = vi.fn().mockResolvedValue(true);
  const navigateByUrl = vi.fn().mockResolvedValue(true);
  const createSpecificAccessRequest = vi.fn(() => options.create ?? of({}));
  const fetchAndRefresh = vi.fn(() => options.refresh ?? of({}));
  let documentTitle = 'Case details';
  const title = {
    getTitle: vi.fn(() => documentTitle),
    setTitle: vi.fn((value: string) => { documentTitle = value; })
  };

  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [CaseSpecificAccessRequestComponent, TranslateStub],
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

describe('Specific access request branch contracts', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('reports a blank reason once and clears the reason and title error when the form changes', async () => {
    const { fixture, createSpecificAccessRequest, currentTitle, title } = await setup();
    const component = fixture.componentInstance;
    const reason = component.formGroup.get('specificReason');
    reason.setValue('   ');

    component.onSubmit();
    component.onSubmit();

    expect(component.errorMessage).toEqual({
      title: 'There is a problem', description: 'Enter a reason', fieldId: 'specific-reason'
    });
    expect(component.submitted).toBe(true);
    expect(createSpecificAccessRequest).not.toHaveBeenCalled();
    expect(currentTitle()).toBe('Error: Case details');
    expect(title.setTitle).toHaveBeenCalledExactlyOnceWith('Error: Case details');

    component.onChange();

    expect(reason.value).toBe('');
    expect(component.submitted).toBe(false);
    expect(currentTitle()).toBe('Case details');
    fixture.destroy();
  });

  it('waits for the refreshed case before navigating after a valid request', async () => {
    const create = new Subject<unknown>();
    const refresh = new Subject<unknown>();
    const { fixture, navigate, createSpecificAccessRequest, fetchAndRefresh } = await setup({ create, refresh });
    const component = fixture.componentInstance;
    component.formGroup.get('specificReason').setValue('Access is required for linked proceedings');

    component.onSubmit();

    expect(createSpecificAccessRequest).toHaveBeenCalledExactlyOnceWith('case-123', {
      specificReason: 'Access is required for linked proceedings'
    });
    create.next({});
    create.complete();
    expect(fetchAndRefresh).toHaveBeenCalledExactlyOnceWith('case-123');
    expect(navigate).not.toHaveBeenCalled();

    refresh.next({});
    expect(component.getSpecificAccessError).toBe(false);
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['success'], { relativeTo: component['route'] });
    fixture.destroy();
  });

  it('shows the service error when request creation fails', async () => {
    const { fixture, currentTitle, createSpecificAccessRequest } = await setup({
      create: throwError(() => new Error('create failed'))
    });
    const component = fixture.componentInstance;
    component.formGroup.get('specificReason').setValue('Access is required for linked proceedings');

    component.onSubmit();

    expect(createSpecificAccessRequest).toHaveBeenCalledOnce();
    expect(component.getSpecificAccessError).toBe(true);
    expect(component.errorMessage).toEqual({
      title: 'There is a problem',
      description: 'Sorry, there is a problem with the service; Try again later.',
      fieldId: 'specific-reason'
    });
    expect(currentTitle()).toBe('Error: Case details');
    fixture.destroy();
  });

  it('shows the service error when refreshing the case fails', async () => {
    const { fixture, currentTitle, createSpecificAccessRequest, fetchAndRefresh } = await setup({
      refresh: throwError(() => new Error('refresh failed'))
    });
    const component = fixture.componentInstance;
    component.formGroup.get('specificReason').setValue('Access is required for linked proceedings');

    component.onSubmit();

    expect(createSpecificAccessRequest).toHaveBeenCalledOnce();
    expect(fetchAndRefresh).toHaveBeenCalledExactlyOnceWith('case-123');
    expect(component.getSpecificAccessError).toBe(true);
    expect(component.errorMessage).toEqual({
      title: 'There is a problem',
      description: 'Sorry, there is a problem with the service; Try again later.',
      fieldId: 'specific-reason'
    });
    expect(currentTitle()).toBe('Error: Case details');
    fixture.destroy();
  });

  it('cancels to My Work and unsubscribes a pending request on destroy', async () => {
    const pending = new Subject<unknown>();
    const { fixture, navigateByUrl } = await setup({ create: pending });
    const component = fixture.componentInstance;
    component.formGroup.get('specificReason').setValue('Access is required for linked proceedings');

    component.onSubmit();
    const subscription = component.$roleAssignmentResponseSubscription;
    component.onCancel();

    expect(navigateByUrl).toHaveBeenCalledExactlyOnceWith('/work/my-work/list');
    expect(subscription.closed).toBe(false);
    fixture.destroy();
    expect(subscription.closed).toBe(true);
  });
});
