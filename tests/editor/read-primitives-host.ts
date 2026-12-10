import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FieldReadModule, YesNoService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';
import { PALETTE_REGISTRY } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/palette-token';
import { PaletteService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/palette.service';

function field(id: string, type: string, value: unknown): CaseField {
  return Object.assign(new CaseField(), {
    id,
    label: id,
    value,
    display_context: 'READONLY',
    field_type: { id: type, type }
  });
}

const moneyTemplateField = (value: unknown) => field('money-template', 'MoneyGBP', value);

@Component({
  standalone: false,
  template: `
    <main>
      <ccd-field-read *ngFor="let caseField of fields" [attr.data-testid]="caseField.id"
        [caseField]="caseField" [formGroup]="formGroup"></ccd-field-read>
      <ccd-read-text-area-field data-testid="textarea-direct-value"
        [caseField]="directTextAreaField" [formGroup]="formGroup"></ccd-read-text-area-field>
      <ccd-read-money-gbp-field *ngFor="let amountCase of amountFields"
        [attr.data-testid]="amountCase.id" [caseField]="amountCase.field" [amount]="amountCase.value">
      </ccd-read-money-gbp-field>
    </main>
  `
})
class ReadPrimitivesHost {
  // The pinned Toolkit TextArea component spec supplies type Text directly.
  readonly directTextAreaField = field('textarea-direct', 'Text', 'First line\nSecond line');
  readonly fields = [
    field('text-value', 'Text', 'Hello world'),
    field('text-undefined', 'Text', undefined),
    field('text-null', 'Text', null),
    field('textarea-value', 'TextArea', 'First line\nSecond line'),
    field('textarea-undefined', 'TextArea', undefined),
    field('textarea-null', 'TextArea', null),
    field('number-value', 'Number', 42),
    field('number-undefined', 'Number', undefined),
    field('number-null', 'Number', null),
    field('yes-no-value', 'YesOrNo', true),
    field('money-value', 'MoneyGBP', 4220),
    field('money-negative', 'MoneyGBP', -4220),
    field('money-pence', 'MoneyGBP', 20),
    field('money-negative-pence', 'MoneyGBP', -20),
    field('money-large', 'MoneyGBP', 420000020),
    field('money-large-negative', 'MoneyGBP', -420000020),
    field('money-undefined', 'MoneyGBP', undefined),
    field('money-null', 'MoneyGBP', null),
    field('money-unsupported', 'MoneyGBP', 'not a number')
  ];
  readonly amountFields = [
    { id: 'money-amount-value', field: moneyTemplateField(undefined), value: 4220 },
    { id: 'money-amount-negative-value', field: moneyTemplateField(undefined), value: -4220 },
    { id: 'money-amount-pence', field: moneyTemplateField(undefined), value: 20 },
    { id: 'money-amount-negative', field: moneyTemplateField(undefined), value: -20 },
    { id: 'money-amount-large', field: moneyTemplateField(undefined), value: 420000020 },
    { id: 'money-amount-large-negative', field: moneyTemplateField(undefined), value: -420000020 },
    { id: 'money-amount-undefined', field: moneyTemplateField(undefined), value: undefined },
    { id: 'money-amount-null', field: moneyTemplateField(undefined), value: null },
    { id: 'money-amount-unsupported', field: moneyTemplateField(undefined), value: 'not a number' }
  ];
  readonly formGroup = new FormGroup({});
}

let fixture: ComponentFixture<ReadPrimitivesHost>;
let yesNoFormatCalls: unknown[] = [];

export async function createReadPrimitivesHost(): Promise<boolean> {
  yesNoFormatCalls = [];
  const yesNoService = new YesNoService();
  await TestBed.configureTestingModule({
    imports: [CommonModule, FieldReadModule],
    declarations: [ReadPrimitivesHost],
    providers: [
      PaletteService,
      { provide: PALETTE_REGISTRY, useValue: PaletteService },
      { provide: YesNoService, useValue: {
        format: (value: unknown) => {
          yesNoFormatCalls.push(value);
          return yesNoService.format(value);
        }
      } },
      { provide: RpxTranslationService, useValue: {
        getTranslation$: (value: string) => of(value),
        getTranslationWithYesOrNo$: (value: string) => of(value)
      } }
    ]
  }).compileComponents();
  fixture = TestBed.createComponent(ReadPrimitivesHost);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return true;
}

export function readReadPrimitivesFormValue(): Record<string, unknown> {
  return fixture.componentInstance.formGroup.getRawValue();
}

export function readReadPrimitivesYesNoFormatCalls(): unknown[] {
  return yesNoFormatCalls;
}
