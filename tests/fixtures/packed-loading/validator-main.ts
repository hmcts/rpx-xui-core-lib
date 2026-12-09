import { Component, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { checkboxesBeCheckedValidator } from '@hmcts/rpx-xui-core-lib/forms/validation';

@Component({
  selector: 'tiny-validator-proof',
  imports: [ReactiveFormsModule],
  template: `<main><h1>Tiny validator proof</h1>
    <form [formGroup]="form"><label><input type="checkbox" formControlName="choice"> Choice</label></form>
    <p data-testid="validity">{{form.valid ? 'valid' : 'invalid'}}</p></main>`,
})
class TinyValidatorProof {
  readonly form = new FormGroup({ choice: new FormControl(false, { nonNullable: true }) }, checkboxesBeCheckedValidator());
}

void bootstrapApplication(TinyValidatorProof, { providers: [provideZonelessChangeDetection()] });
