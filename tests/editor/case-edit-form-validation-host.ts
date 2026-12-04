import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { CaseEditorModule } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';

const textField = (id: string, label: string, displayContext: string) => Object.assign(new CaseField(), {
  id,
  label,
  display_context: displayContext,
  field_type: { id: 'Text', type: 'Text' },
  value: null
});

const editorFields = [
  textField('editor-required', 'Required field', 'MANDATORY'),
  textField('editor-optional', 'Optional field', 'OPTIONAL'),
  Object.assign(new CaseField(), {
    id: 'editor-toggle',
    label: 'Show conditional field',
    display_context: 'MANDATORY',
    field_type: { id: 'YesOrNo', type: 'YesOrNo' },
    value: null
  }),
  Object.assign(textField('editor-conditional', 'Conditional required field', 'MANDATORY'), {
    show_condition: 'editor-toggle="Yes"'
  })
];

@Component({
  template: `<h2>Case edit form validation and state</h2>
    <ng-container *ngIf="page === 1">
      <form [formGroup]="editorForm" (ngSubmit)="continueEditor()">
        <ccd-case-edit-form [fields]="fields" [caseFields]="fields" [formGroup]="editorForm"></ccd-case-edit-form>
        <button type="submit" [disabled]="editorForm.invalid">Continue</button>
      </form>
    </ng-container>
    <ng-container *ngIf="page === 2"><h3>Editor page 2</h3>
      <output data-testid="editor-optional-value">{{ editorForm.get('editor-optional')?.value }}</output>
    </ng-container>
    <output data-testid="editor-page">{{ page }}</output>`,
  standalone: false
})
class CaseEditFormValidationHost {
  readonly fields = editorFields;
  readonly editorForm = new FormGroup({});
  page = 1;

  continueEditor(): void {
    this.page = 2;
  }
}

let fixture: ComponentFixture<CaseEditFormValidationHost>;

export async function createCaseEditFormValidationHost() {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, StoreModule.forRoot({}), EffectsModule.forRoot([]), CaseEditorModule],
    declarations: [CaseEditFormValidationHost],
    providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { data: { case: { tabs: [{ id: 'editor-form', fields: editorFields }] } } } } },
      { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
      { provide: RpxTranslationService, useValue: {
        language: 'en',
        language$: of('en'),
        getTranslation$: (phrase: string) => of(phrase),
        getTranslationWithReplacements$: (phrase: string, replacements: { FIELDLABEL: string }) => of(phrase.replace('%FIELDLABEL%', replacements.FIELDLABEL)),
        getTranslationWithYesOrNo$: (_phrase: string, value: string) => of(value)
      } }
    ]
  }).compileComponents();

  fixture = TestBed.createComponent(CaseEditFormValidationHost);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
}

export function readConditionalFieldHidden(): boolean {
  return editorFields[3].hidden;
}

export function readEditorFormValue(): Record<string, unknown> {
  return fixture.componentInstance.editorForm.value;
}


export function detectCaseEditFormChanges(): void {
  fixture.changeDetectorRef.markForCheck();
  fixture.detectChanges(false);
}
