import { describe, expect, it } from 'vitest';
import { EventEmitter } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { Component, Input, Pipe, PipeTransform } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { CaseEditComponent } from '../case-edit/case-edit.component';
import { CaseEditConfirmComponent } from './case-edit-confirm.component';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform { transform(value: string): string { return value; } }
@Pipe({ name: 'ccdCaseTitle', standalone: false })
class TitleStub implements PipeTransform { transform(value: string): string { return value; } }
@Pipe({ name: 'ccdCaseReference', standalone: false })
class ReferenceStub implements PipeTransform { transform(value: string): string { return value; } }
@Component({ selector: 'ccd-markdown', template: '', standalone: false })
class MarkdownStub { @Input() content: unknown; }

describe('case confirmation form', () => {
  it('reads the configured title from case details', () => {
    const caseEdit = {
      eventTrigger: { case_fields: [] },
      form: new FormGroup({}),
      caseDetails: { state: { title_display: 'Your case title' }, tabs: [], metadataFields: [] },
      confirmation: { getCaseId: () => '123', getStatus: () => 'complete' }
    } as unknown as CaseEditComponent;
    const component = new CaseEditConfirmComponent(caseEdit, {} as Router);
    expect(component.getCaseTitle()).toBe('Your case title');
  });

  it('uses a form group and forwards the confirmation when submitted', () => {
    const submitted = new EventEmitter();
    const emit = vi.spyOn(submitted, 'emit').mockImplementation(() => undefined);
    const caseEdit = {
      eventTrigger: { case_fields: [] }, form: new FormGroup({}), submitted,
      confirmation: { getCaseId: () => '123', getStatus: () => 'complete' }
    } as unknown as CaseEditComponent;
    const component = new CaseEditConfirmComponent(caseEdit, {} as Router);
    expect(component.formGroup instanceof FormGroup).toBe(true);
    component.submit();
    expect(emit).toHaveBeenCalledExactlyOnceWith({ caseId: '123', status: 'complete' });
  });

  it('returns to the case list when confirmation is missing and the case ID is unavailable', () => {
    const caseEdit = { eventTrigger: { case_fields: [] }, form: new FormGroup({}) } as unknown as CaseEditComponent;
    const navigate = vi.fn();
    TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [CaseEditConfirmComponent, TranslateStub, TitleStub, ReferenceStub, MarkdownStub],
      providers: [
        { provide: CaseEditComponent, useValue: caseEdit },
        { provide: Router, useValue: { navigate } }
      ]
    });
    const fixture = TestBed.createComponent(CaseEditConfirmComponent);
    const component = fixture.componentInstance;
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/']);
    expect(component.getCaseId()).toBe('');
  });
});

export const registered = true;
