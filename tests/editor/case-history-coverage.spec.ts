import { CommonModule } from '@angular/common';
import { Component, Directive, Input, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { CaseField, CaseNotifier, CaseTab, CaseView, FieldType, OrderService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';
import { CcdTabFieldsPipe } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { IsCompoundPipe, ReadFieldsFilterPipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseHistoryComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-history/case-history.component';
import { CaseHistory } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-history/domain/case-history.model';
import { CaseHistoryService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-history/services/case-history.service';

export const registered = true;

@Component({
  selector: 'ccd-case-header',
  template: '<header data-test="case-header">{{ caseDetails?.case_id }}</header>',
  standalone: false
})
class CaseHeaderStub {
  @Input() public caseDetails: CaseView;
}

@Component({
  selector: 'ccd-field-read',
  template: '<span data-test="field-value" [attr.data-case-reference]="caseReference">{{ caseField?.label }}: {{ caseField?.value }}</span>',
  standalone: false
})
class FieldReadStub {
  @Input() public caseField: CaseField;
  @Input() public caseReference: string;
}

@Directive({ selector: '[ccdLabelSubstitutor]', standalone: false })
class LabelSubstitutorStub {
  @Input() public caseField: CaseField;
  @Input() public contextFields: CaseField[];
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

const textField = (id: string, label: string, order: number, value: string) => {
  const field = new CaseField();
  field.id = id;
  field.label = label;
  field.order = order;
  field.value = value;
  field.display_context = 'OPTIONAL';
  field.field_type = Object.assign(new FieldType(), { id: 'Text', type: 'Text' });
  return field;
};

const tab = (id: string, label: string, order: number, fields: CaseField[], showCondition = '') => {
  const value = new CaseTab();
  value.id = id;
  value.label = label;
  value.order = order;
  value.fields = fields;
  value.show_condition = showCondition;
  return value;
};

function history(tabs: CaseTab[]): CaseHistory {
  return Object.assign(new CaseHistory(), {
    case_id: 'HISTORY-123',
    tabs,
    event: {
      id: 1,
      timestamp: '2025-03-04T10:30:00.000Z',
      summary: 'Updated address',
      comment: '',
      event_id: 'update-address',
      event_name: 'Update address',
      state_id: 'Submitted',
      state_name: 'Submitted',
      user_id: 5,
      user_first_name: 'Anne',
      user_last_name: 'Smith'
    }
  });
}

async function createHost(response: CaseHistory | null = history([]), eventId: string | null = 'route-event') {
  TestBed.resetTestingModule();
  const caseView = new Subject<CaseView>();
  const caseHistoryService = { get: vi.fn(() => of(response)) };
  const orderService = new OrderService();
  const alertService = { error: vi.fn() };
  const route = { snapshot: { paramMap: { get: vi.fn(() => eventId) } } };

  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [
      CaseHistoryComponent,
      CaseHeaderStub,
      FieldReadStub,
      LabelSubstitutorStub,
      TranslateStub,
      DateStub,
      DashStub,
      CcdTabFieldsPipe,
      ReadFieldsFilterPipe,
      IsCompoundPipe
    ],
    providers: [
      { provide: ActivatedRoute, useValue: route },
      { provide: AlertService, useValue: alertService },
      { provide: OrderService, useValue: orderService },
      { provide: CaseNotifier, useValue: { caseView: caseView.asObservable() } },
      { provide: CaseHistoryService, useValue: caseHistoryService }
    ]
  }).compileComponents();

  const fixture = TestBed.createComponent(CaseHistoryComponent);
  fixture.componentInstance.event = 'input-event';
  fixture.detectChanges();
  return { fixture, caseView, caseHistoryService, alertService, route };
}

function createCaseView(): CaseView {
  return Object.assign(new CaseView(), {
    case_id: 'CASE-456',
    case_type: {
      id: 'AddressBookCase',
      name: 'Address Book Case',
      jurisdiction: { id: 'TEST', name: 'Test' }
    },
    channels: [],
    state: { id: 'CaseCreated', name: 'Case created' },
    tabs: [],
    triggers: [],
    events: []
  });
}

const caseView = createCaseView();

describe('Migrated CaseHistoryComponent', () => {
  it('forwards the complete case view to the case header', async () => {
    const host = await createHost(history([]));
    const expectedCaseView = createCaseView();
    host.caseView.next(createCaseView());
    await host.fixture.whenStable();
    host.fixture.changeDetectorRef.detectChanges();

    const header = host.fixture.debugElement.query(By.directive(CaseHeaderStub)).componentInstance as CaseHeaderStub;
    expect(header.caseDetails).toEqual(expectedCaseView);
  });

  it('keeps history empty while loading, then renders event details and the case header', async () => {
    const host = await createHost(history([]));
    const { fixture, caseView: caseViewSource, caseHistoryService, route } = host;

    expect(fixture.componentInstance.isDataLoaded()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-test="case-header"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.EventDetails')).toBeNull();

    caseViewSource.next(caseView);
    await fixture.whenStable();
    fixture.changeDetectorRef.detectChanges();

    expect(caseHistoryService.get).toHaveBeenCalledWith('CASE-456', 'route-event');
    expect(route.snapshot.paramMap.get).toHaveBeenCalledWith(CaseHistoryComponent.PARAM_EVENT_ID);
    expect(fixture.componentInstance.isDataLoaded()).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-test="case-header"]')!.textContent!.trim()).toBe('CASE-456');
    const headings = Array.from(fixture.nativeElement.querySelectorAll('h2')).map((node: Element) => node.textContent!.trim());
    expect(headings).toEqual(['Event Details', 'Case Details']);
    expect(fixture.nativeElement.querySelector('.EventDetails')!.textContent).toContain('Updated address');
  });

  it('renders tabs and fields in ascending order while omitting tabs and compound fields that fail their conditions', async () => {
    const firstName = textField('PersonFirstName', 'First name', 2, 'Janet');
    const lastName = textField('PersonLastName', 'Last name', 1, 'Parker');
    const emptyComplex = new CaseField();
    emptyComplex.id = 'PersonComplex';
    emptyComplex.label = 'Complex field';
    emptyComplex.order = 3;
    emptyComplex.display_context = 'OPTIONAL';
    emptyComplex.show_condition = 'PersonLastName="Parker"';
    emptyComplex.field_type = Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: [] });
    const nameTab = tab('NameTab', 'Name', 1, [firstName, lastName, emptyComplex], 'PersonFirstName="Janet"');
    const hiddenTab = tab('AddressTab', 'Address', 2, [], 'PersonFirstName="Janet"');
    const otherTab = tab('OtherTab', 'Some Tab', 3, []);
    const host = await createHost(history([hiddenTab, otherTab, nameTab]));
    const { fixture, caseView: caseViewSource } = host;

    caseViewSource.next(caseView);
    await fixture.whenStable();
    fixture.changeDetectorRef.detectChanges();

    const sections = Array.from(fixture.nativeElement.querySelectorAll('h3')).map((node: Element) => node.textContent!.trim());
    expect(sections).toEqual(['Name', 'Some Tab']);
    const rows = fixture.nativeElement.querySelectorAll('#NameTab tr');
    expect(Array.from(rows).map((row: Element) => row.querySelector('th')!.textContent!.trim())).toEqual(['Last name', 'First name']);
    expect(Array.from(fixture.nativeElement.querySelectorAll('[data-test="field-value"]'))
      .map((field: Element) => field.textContent!.trim())).toEqual(['Last name: Parker', 'First name: Janet']);
    expect(fixture.nativeElement.querySelector('#AddressTab')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('#NameTab tr.compound-field')).toHaveLength(0);
    expect(fixture.debugElement.queryAll(By.directive(FieldReadStub))).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('[data-test="field-value"]').getAttribute('data-case-reference')).toBe('HISTORY-123');
  });

  it('uses the input event ID when the route has no event parameter and renders an empty case-history section', async () => {
    const host = await createHost(history([]), null);
    const { fixture, caseView: caseViewSource, caseHistoryService } = host;

    caseViewSource.next(caseView);
    await fixture.whenStable();
    fixture.changeDetectorRef.detectChanges();

    expect(caseHistoryService.get).toHaveBeenCalledWith('CASE-456', 'input-event');
    expect(fixture.componentInstance.isDataLoaded()).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('.caseHistorySection')).toHaveLength(0);
    expect(fixture.nativeElement.querySelector('.EventDetails')).not.toBeNull();
  });
});
