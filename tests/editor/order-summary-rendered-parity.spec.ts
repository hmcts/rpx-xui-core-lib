import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { WriteOrderSummaryFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldReadModule, ReadOrderSummaryFieldComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;

type Fee = { value: { FeeCode: string; FeeAmount: string; FeeDescription: string; FeeVersion: string } };
type OrderSummary = { PaymentReference: string; Fees: Fee[]; PaymentTotal: string };

const orderSummary: OrderSummary = {
  PaymentReference: 'RC-1521-1095-0964-3143',
  Fees: [
    { value: { FeeCode: 'FEE0001', FeeAmount: '4545', FeeDescription: 'First fee description', FeeVersion: '1' } },
    { value: { FeeCode: 'FEE0002', FeeAmount: '0455', FeeDescription: 'Second fee description', FeeVersion: '2' } }
  ],
  PaymentTotal: '5000'
};

function caseField(value: OrderSummary | null | undefined, displayContext = 'READONLY'): CaseField {
  const fieldType = Object.assign(new FieldType(), { id: 'PersonOrderSummary', type: 'Complex' });
  return Object.assign(new CaseField(), {
    id: 'PersonOrderSummary', label: 'Order summary', display_context: displayContext,
    field_type: fieldType, value
  });
}

const fixtures: ComponentFixture<unknown>[] = [];

async function setup(): Promise<void> {
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, FieldReadModule, RpxTranslationPipeModule],
    declarations: [WriteOrderSummaryFieldComponent],
    providers: [
      provideRouter([]),
      { provide: RpxTranslationService, useValue: {
        language: 'en', language$: new BehaviorSubject('en'),
        getTranslation$: (value: string) => of(value),
        getTranslationWithReplacements$: (value: string) => of(value)
      } }
    ]
  }).compileComponents();
}

async function renderReader(value: OrderSummary | null | undefined): Promise<HTMLElement> {
  await setup();
  const fixture = TestBed.createComponent(ReadOrderSummaryFieldComponent);
  fixtures.push(fixture);
  fixture.componentInstance.caseField = caseField(value);
  fixture.componentInstance.formGroup = new FormGroup({});
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

async function renderWriter(value: OrderSummary): Promise<HTMLElement> {
  await setup();
  const fixture = TestBed.createComponent(WriteOrderSummaryFieldComponent);
  fixtures.push(fixture);
  fixture.componentInstance.caseField = caseField(value, 'MANDATORY');
  fixture.componentInstance.formGroup = new FormGroup({});
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function assertPopulatedTable(root: HTMLElement): void {
  const table = root.querySelector('table');
  expect(table).not.toBeNull();
  const header = Array.from(table!.querySelectorAll('thead tr > *')).map(cell => cell.textContent!.trim());
  expect(header).toEqual(['', 'Code', 'Description', 'Amount']);

  const rows = Array.from(table!.querySelectorAll('tbody tr'));
  expect(rows).toHaveLength(3);
  expect(Array.from(rows[0].querySelectorAll(':scope > td')).map(cell => cell.textContent!.trim()))
    .toEqual(['FEE0001', 'First fee description', '£45.45']);
  expect(Array.from(rows[1].querySelectorAll(':scope > td')).map(cell => cell.textContent!.trim()))
    .toEqual(['FEE0002', 'Second fee description', '£4.55']);
  expect(Array.from(rows[2].querySelectorAll(':scope > td')).map(cell => cell.textContent!.trim()))
    .toEqual(['', 'Total', '£50.00']);
}

function assertEmptyTable(root: HTMLElement): void {
  const table = root.querySelector('table');
  expect(table).not.toBeNull();
  expect(Array.from(table!.querySelectorAll('thead tr > *')).map(cell => cell.textContent!.trim()))
    .toEqual(['', 'Code', 'Description', 'Amount']);
  const bodyRows = Array.from(table!.querySelectorAll('tbody tr'));
  expect(bodyRows).toHaveLength(1);
  expect(Array.from(bodyRows[0].querySelectorAll(':scope > td')).map(cell => cell.textContent!.trim()))
    .toEqual(['', 'Total', '']);
}

describe('OrderSummary rendered Toolkit parity', () => {
  afterEach(() => {
    for (const fixture of fixtures.splice(0)) {
      fixture.destroy();
      fixture.nativeElement.remove();
    }
    TestBed.resetTestingModule();
  });

  it('reader renders fee rows, GBP amounts and the payment total', async () => {
    assertPopulatedTable(await renderReader(orderSummary));
  });

  it('reader renders an empty table for an undefined value', async () => {
    assertEmptyTable(await renderReader(undefined));
  });

  it('reader renders an empty table for a null value', async () => {
    assertEmptyTable(await renderReader(null));
  });

  it('writer renders its saved fee rows, GBP amounts and payment total', async () => {
    const root = await renderWriter(orderSummary);
    assertPopulatedTable(root);
  });
});
