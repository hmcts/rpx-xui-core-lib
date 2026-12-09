import { describe, expect, it } from 'vitest';
import { Component, EventEmitter, Input, Pipe, PipeTransform } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormGroup } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CaseEditComponent } from '../case-edit/case-edit.component';
import { CaseEditConfirmComponent } from './case-edit-confirm.component';
import { MarkdownComponentModule } from '../../palette/markdown/markdown-component.module';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform { transform(value: string): string { return value; } }
@Pipe({ name: 'ccdCaseTitle', standalone: false })
class TitleStub implements PipeTransform { transform(value: string): string { return value; } }
@Pipe({ name: 'ccdCaseReference', standalone: false })
class ReferenceStub implements PipeTransform { transform(value: string): string { return value; } }
@Component({ selector: 'ccd-markdown', template: '', standalone: false })
class MarkdownStub { @Input() content: unknown; }

describe('case confirmation rendering', () => {
  it('renders the configured confirmation header and Markdown body', async () => {
    TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, MarkdownComponentModule],
      declarations: [CaseEditConfirmComponent, TranslateStub],
      providers: [
        { provide: CaseEditComponent, useValue: {
          eventTrigger: { name: 'Test', case_fields: [] },
          form: new FormGroup({}),
          submitted: new EventEmitter(),
          confirmation: {
            getCaseId: () => '123',
            getStatus: () => 'complete',
            getHeader: () => 'Your case was submitted',
            getBody: () => 'The **case** was submitted.'
          }
        } },
        { provide: Router, useValue: {} }
      ]
    });
    const fixture = TestBed.createComponent(CaseEditConfirmComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#confirmation-header')?.textContent).toContain('Your case was submitted');
    expect(fixture.nativeElement.querySelector('#confirmation-body strong')?.textContent).toBe('case');
  });

  it('binds its form and submits through the rendered button', () => {
    const submitted = new EventEmitter();
    const emit = vi.spyOn(submitted, 'emit').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [CaseEditConfirmComponent, TranslateStub, TitleStub, ReferenceStub, MarkdownStub],
      providers: [
        { provide: CaseEditComponent, useValue: { eventTrigger: { name: 'Test', case_fields: [] }, form: new FormGroup({}), submitted, confirmation: { getCaseId: () => '123', getStatus: () => 'complete', getHeader: () => '', getBody: () => '' } } },
        { provide: Router, useValue: {} }
      ]
    });
    const fixture = TestBed.createComponent(CaseEditConfirmComponent);
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    expect(form).not.toBeNull();
    const submit = form.querySelector<HTMLButtonElement>('button[type=submit]');
    expect(submit).not.toBeNull();
    expect(submit!.textContent).toContain('Close and Return to case details');
    submit!.click();
    expect(emit).toHaveBeenCalledExactlyOnceWith({ caseId: '123', status: 'complete' });
  });
});
export const registered = true;
