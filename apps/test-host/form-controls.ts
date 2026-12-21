import {JsonPipe} from '@angular/common';
import {Component, importProvidersFrom} from '@angular/core';
import {FormControl, FormGroup} from '@angular/forms';
import {bootstrapApplication} from '@angular/platform-browser';
import {RpxTranslationModule} from '@hmcts/rpx-xui-core-lib/i18n';
import {GovDateModule} from '@hmcts/rpx-xui-core-lib/ui/gov-date';
import {GovFileUploadModule} from '@hmcts/rpx-xui-core-lib/ui/gov-file-upload';
import {GovInputModule} from '@hmcts/rpx-xui-core-lib/ui/gov-input';
import {GovSelectModule} from '@hmcts/rpx-xui-core-lib/ui/gov-select';
import {GovTextareaModule} from '@hmcts/rpx-xui-core-lib/ui/gov-textarea';
import type {ErrorMessagesModel, GovUiConfigModel} from '@hmcts/rpx-xui-core-lib/ui/gov-input';

@Component({
  selector: 'core-test-host',
  imports: [JsonPipe, GovDateModule, GovFileUploadModule, GovInputModule, GovSelectModule, GovTextareaModule],
  template: `<main>
    <h1>Form controls demo</h1>
    <p>Error messages are supplied by the demo parent. Date validity uses the library validator.</p>
    <xuilib-gov-select [group]="form" [items]="priorities" [config]="priorityConfig" [errorMessage]="suppliedError('Choose a priority')" />
    <xuilib-gov-uk-textarea [group]="form" [config]="notesConfig" [errorMessage]="suppliedError('Enter case notes')" />
    <xuilib-gov-uk-input [group]="form" [config]="disabledInputConfig" [errorMessage]="suppliedError('Enter the disabled value')" />
    <xuilib-gov-uk-file-upload [group]="form" [config]="fileConfig" [errorMessage]="suppliedError('Choose a supporting file')" />
    <button type="button" (click)="showErrors = !showErrors">Toggle supplied errors</button>
    <button type="button" (click)="toggleDisabledInput()">Toggle disabled control</button>
    <xuilib-gov-uk-date [formGroup]="dateForm" [isOptional]="true" [config]="dateConfig" [errorMessage]="dateError" />
    <h2>Parent form values</h2>
    <pre data-testid="controls-value">{{form.getRawValue() | json}}</pre>
    <p>Date valid: <output data-testid="date-valid">{{dateForm.valid}}</output></p>
    <pre data-testid="date-value">{{dateForm.getRawValue() | json}}</pre>
  </main>`,
})
class FormControlsGallery {
  readonly priorities = [{id: 'routine', value: 'routine', label: 'Routine'}, {id: 'urgent', value: 'urgent', label: 'Urgent'}];
  readonly form = new FormGroup({priority: new FormControl('routine'), notes: new FormControl(''), disabledValue: new FormControl({value: 'Unavailable value', disabled: true}), supportingFile: new FormControl(''), untouched: new FormControl('preserved')});
  readonly dateForm = new FormGroup({hearing_day: new FormControl(''), hearing_month: new FormControl(''), hearing_year: new FormControl('')});
  readonly priorityConfig: GovUiConfigModel = {id: 'priority', label: 'Priority', hint: 'Choose how soon to review.'};
  readonly notesConfig: GovUiConfigModel = {id: 'case-notes', key: 'notes', label: 'Case notes', hint: 'Include only synthetic notes.', rows: 3};
  readonly disabledInputConfig: GovUiConfigModel = {id: 'disabled-value', name: 'disabledValue', label: 'Disabled value'};
  readonly fileConfig: GovUiConfigModel = {id: 'supportingFile', name: 'supportingFile', label: 'Supporting file', hint: 'Choose a synthetic text file.'};
  readonly dateConfig: GovUiConfigModel = {id: 'hearing', label: 'Hearing date (optional)'};
  showErrors = false;

  suppliedError(message: string): ErrorMessagesModel { return this.showErrors ? {isInvalid: true, messages: [message]} : {isInvalid: false, messages: []}; }
  toggleDisabledInput(): void {
    const control = this.form.controls.disabledValue;
    if (control.disabled) control.enable();
    else control.disable();
  }
  get dateError(): ErrorMessagesModel { return this.dateForm.invalid ? {isInvalid: true, messages: ['Enter a valid hearing date']} : {isInvalid: false, messages: []}; }
}

export function startFormControlsGallery() {
  return bootstrapApplication(FormControlsGallery, {providers: [importProvidersFrom(RpxTranslationModule.forRoot({baseUrl: '/translations', debounceTimeMs: 20, validity: {days: 1}, testMode: false}))]});
}
