import { CommonModule, TitleCasePipe, UpperCasePipe } from '@angular/common';
import { Component, EventEmitter, Input, Output, Pipe, PipeTransform, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  OrganisationConverter,
  OrganisationService,
  PaletteContext,
  ReadOrganisationFieldComponent,
  ReadOrganisationFieldRawComponent,
  ReadOrganisationFieldTableComponent
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CloseQueryComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/close-query/close-query.component';
import { QueryEventCompletionComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/query-event-completion/query-event-completion.component';
import { QueryWriteAddDocumentsComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/query-write/query-write-add-documents/query-write-add-documents.component';
import { EventLogDetailsComponent } from '../../projects/core-lib/case/history-read/lib/history/event-log/event-log-details.component';
import { WriteOrganisationComplexFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/organisation/write-organisation-complex-field.component';

export const registered = true;

@Component({
  selector: 'ccd-case-event-completion',
  template: '',
  standalone: false
})
class CaseEventCompletionStub {
  @Input() public eventCompletionParams: unknown;
  @Output() public eventCanBeCompleted = new EventEmitter<boolean>();
}

@Component({
  selector: 'ccd-write-collection-field',
  template: '',
  standalone: false
})
class WriteCollectionFieldStub {
  @Input() public formGroup: FormGroup;
  @Input() public caseField: CaseField;
}

@Component({ selector: 'ccd-markdown', template: '<div data-test="organisation-address">{{ content }}</div>', standalone: false })
class MarkdownStub {
  @Input() public content: string;
}

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  public transform(value: string): string { return value; }
}

@Pipe({ name: 'ccdDate', standalone: false })
class DateStub implements PipeTransform {
  public transform(value: string): string { return value; }
}

@Pipe({ name: 'ccdDash', standalone: false })
class DashStub implements PipeTransform {
  public transform(value: string): string { return value || '-'; }
}

describe('Migrated Toolkit component parity', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, TitleCasePipe, UpperCasePipe],
      declarations: [
        CloseQueryComponent,
        QueryEventCompletionComponent,
        QueryWriteAddDocumentsComponent,
        EventLogDetailsComponent,
        ReadOrganisationFieldComponent,
        ReadOrganisationFieldRawComponent,
        ReadOrganisationFieldTableComponent,
        WriteOrganisationComplexFieldComponent,
        CaseEventCompletionStub,
        WriteCollectionFieldStub,
        MarkdownStub,
        TranslateStub,
        DateStub,
        DashStub
      ],
      providers: [
        OrganisationConverter,
        { provide: OrganisationService, useValue: { getActiveOrganisations: vi.fn(() => of([decoyOrganisation, organisation])) } }
      ]
    }).compileComponents();
  });

  it('binds the close-query checkbox to the supplied form and renders its warning', () => {
    const form = new FormGroup({ closeQuery: new FormControl(false, { nonNullable: true }) });
    const fixture = TestBed.createComponent(CloseQueryComponent);
    fixture.componentInstance.formGroup = form;
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector('#closeQuery') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Closing this query means the parties can no longer send messages in this thread.');

    checkbox.click();
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(form.controls['closeQuery'].value).toBe(true);
  });

  it('passes completion parameters to the child and forwards its callback to the handler', () => {
    const fixture = TestBed.createComponent(QueryEventCompletionComponent);
    const params = { caseId: 'CASE-123', eventId: 'respond-to-query', task: { id: 'task-1' } };
    fixture.componentInstance.eventCompletionParams = params as never;
    fixture.detectChanges();

    const child = fixture.debugElement.query(By.directive(CaseEventCompletionStub)).componentInstance as CaseEventCompletionStub;
    expect(child.eventCompletionParams).toBe(params);
    const callback = vi.spyOn(fixture.componentInstance, 'onEventCanBeCompleted');
    child.eventCanBeCompleted.emit(true);
    expect(callback).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('maps attachment documents, filters incomplete rows, emits uploaded documents and unsubscribes on destroy', () => {
    const fixture = TestBed.createComponent(QueryWriteAddDocumentsComponent);
    const component = fixture.componentInstance;
    const document = {
      originalDocumentName: 'evidence.pdf',
      _links: {
        self: { href: '/documents/doc-1' },
        binary: { href: '/documents/doc-1/binary' }
      }
    };
    component.formGroup = new FormGroup({ attachments: new FormControl([document]) });
    const uploaded = { id: 'row-1', value: { document_filename: 'evidence.pdf', document_url: '/documents/doc-1', document_binary_url: '/documents/doc-1/binary' } };
    const secondUploaded = { id: 'row-3', value: { document_filename: 'supporting.pdf', document_url: '/documents/doc-2', document_binary_url: '/documents/doc-2/binary' } };
    const pending: { id: string; value: { document_filename: string | null; document_url: string | null; document_binary_url: string | null } } = {
      id: 'row-2', value: { document_filename: null, document_url: null, document_binary_url: null }
    };
    const collection = new FormArray<FormControl>([new FormControl(uploaded), new FormControl(pending), new FormControl(secondUploaded)]);
    component.documentFormGroup.addControl(QueryWriteAddDocumentsComponent.DOCUMENTS_FORM_CONTROL_NAME, collection);
    const emitted: unknown[] = [];
    component.documentCollectionUpdate.subscribe(value => emitted.push(value));
    fixture.detectChanges();

    expect(component.mockDocumentCaseField).toBeInstanceOf(CaseField);
    expect(component.mockDocumentCaseField.id).toBe('documentCollection');
    expect(component.mockDocumentCaseField.label).toBe('Attach a document');
    expect(component.mockDocumentCaseField.value).toEqual([{
      id: null,
      value: {
        document_filename: 'evidence.pdf',
        document_url: '/documents/doc-1',
        document_binary_url: '/documents/doc-1/binary'
      }
    }]);
    expect(fixture.debugElement.query(By.directive(WriteCollectionFieldStub)).componentInstance.caseField)
      .toBe(component.mockDocumentCaseField);

    collection.setValue([uploaded, pending, secondUploaded]);
    expect(emitted).toEqual([[uploaded.value, secondUploaded.value]]);

    fixture.destroy();
    collection.at(0).setValue(pending);
    expect(emitted).toHaveLength(1);
  });

  it('uses the default and caller-provided labels for the synthetic query document field', () => {
    const fixture = TestBed.createComponent(QueryWriteAddDocumentsComponent);
    const component = fixture.componentInstance;
    component.formGroup = new FormGroup({ attachments: new FormControl([]) });
    fixture.detectChanges();

    expect(component.mockDocumentCaseField.label).toBe('Attach a document');

    component.label = 'Supporting evidence';
    component.ngOnInit();

    expect(component.mockDocumentCaseField.label).toBe('Supporting evidence');
  });

  it('passes the caller-provided hint to the synthetic query document field', () => {
    const fixture = TestBed.createComponent(QueryWriteAddDocumentsComponent);
    const component = fixture.componentInstance;
    component.formGroup = new FormGroup({ attachments: new FormControl([]) });
    component.hintText = 'Upload evidence relevant to this query';
    fixture.detectChanges();

    expect(component.mockDocumentCaseField.hint_text).toBe('Upload evidence relevant to this query');
  });

  it('renders event details and substitutes a dash for empty summary and comment', () => {
    const fixture = TestBed.createComponent(EventLogDetailsComponent);
    fixture.componentInstance.event = {
      id: 5,
      timestamp: '2026-11-28T10:00:00Z',
      summary: '',
      comment: '',
      event_id: 'updateCase',
      event_name: 'Update a case',
      state_id: 'CaseUpdated',
      state_name: 'Case Updated',
      user_id: 7,
      user_last_name: 'smith',
      user_first_name: 'justin',
      significant_item: null
    } as never;
    fixture.detectChanges();

    const rows = Array.from(fixture.nativeElement.querySelectorAll('tbody tr')) as HTMLTableRowElement[];
    expect(rows).toHaveLength(6);
    expect(rows.map(row => [
      row.querySelector('th')?.textContent?.trim(),
      row.querySelector('td')?.textContent?.trim()
    ])).toEqual([
      ['Date', '2026-11-28T10:00:00Z'],
      ['Author', 'Justin SMITH'],
      ['End state', 'Case Updated'],
      ['Event', 'Update a case'],
      ['Summary', '-'],
      ['Comment', '-']
    ]);
  });

  it('renders the selected organisation through the raw reader', async () => {
    await expectOrganisationReader(ReadOrganisationFieldRawComponent);
  });

  it('renders the selected organisation through the table reader', async () => {
    await expectOrganisationReader(ReadOrganisationFieldTableComponent);
  });

  it('sets table context when an organisation field has a display context parameter', () => {
    const fixture = TestBed.createComponent(ReadOrganisationFieldComponent);
    const field = Object.assign(new CaseField(), { display_context_parameter: 'test' });
    fixture.componentInstance.caseField = field;
    fixture.componentInstance.caseFields = [field];
    fixture.detectChanges();

    expect(fixture.componentInstance.context).toBe(PaletteContext.TABLE_VIEW);
  });

  it('renders selected organisation identity in the writer hidden fields', async () => {
    const fixture: ComponentFixture<WriteOrganisationComplexFieldComponent> = TestBed.createComponent(WriteOrganisationComplexFieldComponent);
    fixture.componentInstance.selectedOrg$ = of({
      organisationIdentifier: 'ORG-42',
      name: 'Example Chambers',
      address: '1 Court Road<br>London<br>SW1A 1AA<br>'
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const fields = Array.from(fixture.nativeElement.querySelectorAll('input[type="hidden"]')) as HTMLInputElement[];
    expect(fields.map(field => [field.name, field.value])).toEqual([
      ['organisationID', 'ORG-42'],
      ['organisationName', 'Example Chambers']
    ]);
  });
});

const organisation = {
  organisationIdentifier: 'ORG-42',
  name: 'Example Chambers',
  addressLine1: '1 Court Road',
  addressLine2: 'Example Building',
  addressLine3: 'Court Quarter',
  townCity: 'London',
  county: 'Greater London',
  country: 'England',
  postCode: 'SW1A 1AA'
};

const decoyOrganisation = {
  ...organisation,
  organisationIdentifier: 'ORG-DECOY',
  name: 'Decoy Chambers',
  addressLine1: '99 Wrong Road',
  postCode: 'ZZ1 1ZZ'
};

async function expectOrganisationReader(
  componentType: Type<ReadOrganisationFieldRawComponent | ReadOrganisationFieldTableComponent>
): Promise<void> {
  const fixture = TestBed.createComponent(componentType);
  const field = new CaseField();
  field.id = 'respondentOrganisation';
  field.label = 'Respondent organisation';
  field.value = { OrganisationID: organisation.organisationIdentifier, OrganisationName: 'stale caller name' };
  field.field_type = Object.assign(new FieldType(), { id: 'Organisation', type: 'Complex', complex_fields: [] });
  const component = fixture.componentInstance;
  component.caseField = field;
  component.caseFields = [field];
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  const expected = {
    organisationIdentifier: 'ORG-42',
    name: 'Example Chambers',
    address: '1 Court Road<br>Example Building<br>Court Quarter<br>London<br>Greater London<br>England<br>SW1A 1AA<br>'
  };
  expect(await firstValueFrom(component.selectedOrg$)).toEqual(expected);

  const host: HTMLElement = fixture.nativeElement;
  const tables = host.querySelectorAll<HTMLTableElement>('table[aria-describedby="selected organisation field table"]');
  expect(tables).toHaveLength(1);
  const rows = Array.from(tables[0].rows, row => Array.from(row.querySelectorAll('td'), cell => cell.textContent?.trim()));
  expect(rows).toEqual([
    ['Name:', expected.name],
    ['Address:', expected.address]
  ]);
}
