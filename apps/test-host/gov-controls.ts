import { JsonPipe } from '@angular/common';
import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormControl, FormGroup } from '@angular/forms';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { GovTextareaModule } from '@hmcts/rpx-xui-core-lib/ui/gov-textarea';
import { GovCheckboxModule } from '@hmcts/rpx-xui-core-lib/ui/gov-checkbox';
import { GovCheckboxesModule } from '@hmcts/rpx-xui-core-lib/ui/gov-checkboxes';
import { GovRadioModule } from '@hmcts/rpx-xui-core-lib/ui/gov-radio';
import { GovRadiosModule } from '@hmcts/rpx-xui-core-lib/ui/gov-radios';
import { GovFileUploadModule } from '@hmcts/rpx-xui-core-lib/ui/gov-file-upload';
import { GovInputModule } from '@hmcts/rpx-xui-core-lib/ui/gov-input';
@Component({ selector: 'core-test-host', imports: [JsonPipe, GovInputModule, GovTextareaModule, GovCheckboxModule, GovCheckboxesModule, GovRadioModule, GovRadiosModule, GovFileUploadModule], template: `
@if (configuredErrors) {
<main>
  <h1>Configured supplied errors</h1>
  <button type="button" (click)="toggleConfiguredErrors()">Toggle supplied errors</button>
  <xuilib-gov-uk-textarea [group]="form" [config]="notes" [errorMessage]="configuredNotesError" />
  <section data-testid="supplied-error-messages">
    <xuilib-gov-uk-error-message [config]="{id: 'notes'}" [errorMessage]="configuredNotesError" />
    <xuilib-gov-uk-error-message [config]="{id: 'priority'}" [errorMessage]="configuredPriorityError" />
  </section>
</main>
} @else if (checkboxLifecycle) {
<main>
  <h1>Service selections</h1>
  <xuilib-gov-uk-checkboxes data-testid="service-selections" [group]="serviceForm" [config]="serviceSelections" [items]="serviceItems" [errorMessage]="serviceError" />
  <button type="button" (click)="serviceForm.controls.selections.setValue(['alpha'])">Seed Alpha service</button>
  <button type="button" (click)="showServiceError()">Show service selection error</button>
  <output data-testid="service-form-value">{{serviceForm.getRawValue() | json}}</output>
</main>
} @else if (!radioOwner) {<main><h1>Form control migration</h1><button type="button" (click)="showErrors()">Show errors</button><button type="button" (click)="clearErrors()">Clear errors</button><button type="button" (click)="emptyErrors()">Empty errors</button><button type="button" (click)="form.reset()">Reset form</button><button type="button" (click)="form.controls.choices.setValue(['second'])">Seed second choice</button><button type="button" (click)="translations.language = 'cy'">Cymraeg</button>
<xuilib-gov-uk-textarea [group]="form" [config]="notes" [errorMessage]="error" />
<xuilib-gov-uk-textarea [group]="form" [config]="otherNotes" [errorMessage]="error" />
<xuilib-gov-uk-textarea [group]="form" [config]="missingHintNotes" [errorMessage]="error" />
<xuilib-gov-uk-checkboxes [group]="form" [config]="choices" [items]="items" [errorMessage]="error" />
<xuilib-gov-checkbox [group]="form" [config]="directCheckbox" />
<xuilib-gov-uk-radios [options]="radios" [errors]="error" />
<xuilib-gov-radio [group]="form" [config]="singleRadio" />
<xuilib-gov-uk-file-upload [group]="form" [config]="file" [errorMessage]="error" />
<output data-testid="notes-value">{{form.controls.notes.value}}</output>
<output data-testid="choices-value">{{form.controls.choices.value?.join(',')}}</output>
<output data-testid="direct-checkbox-value">{{form.controls.directCheckbox.value}}</output>
<output data-testid="radio-value">{{form.controls.answer.value}}</output>
<output data-testid="standalone-radio-value">{{form.controls.standaloneAnswer.value}}</output>
<output data-testid="file-value">{{form.controls.document.value}}</output></main>} @else {<main><h1>Radio ownership</h1>
@if (radioOwner === 'forms') {
<form id="radio-owner-a">@if (showOwner) {<xuilib-gov-uk-radios [options]="ownerA" />}</form>
<form id="radio-owner-b"><xuilib-gov-uk-radios [options]="ownerB" /></form>
} @else {
<section id="radio-owner-a">@if (showOwner) {<xuilib-gov-uk-radios [options]="ownerA" />}</section>
<section id="radio-owner-b"><xuilib-gov-uk-radios [options]="ownerB" /></section>
}
<button type="button" (click)="replaceOwnerControl()">Replace first control</button>
<button type="button" (click)="showOwner = !showOwner">Toggle first options</button>
<output data-testid="owner-a-value">{{ownerFormA.controls.answer.value}}</output>
<output data-testid="owner-b-value">{{ownerFormB.controls.answer.value}}</output></main>}` })
class GovControlsGallery {
  constructor(public translations: RpxTranslationService) {}
  readonly configuredErrors = new URL(window.location.href).searchParams.has('configured-errors');
  configuredErrorsVisible = false;
  readonly checkboxLifecycle = new URL(window.location.href).searchParams.has('checkbox-lifecycle');
  readonly serviceForm = new FormGroup({ name: new FormControl(''), selections: new FormControl<string[]>(['alpha']) });
  readonly serviceSelections = { id: 'service-selections', name: 'selections', legend: 'Services', hint: 'Select the services that apply.', rows: 2 };
  readonly serviceItems = [
    { id: 'alpha-service', value: 'alpha', label: 'Alpha service' },
    { id: 'beta-service', value: 'beta', label: 'Beta service', hint: 'A second option.' },
    { id: 'gamma-service', value: 'gamma', label: 'Gamma service' }
  ];
  serviceError = { isInvalid: false, messages: [] as string[] };
  showServiceError() { this.serviceError = { isInvalid: true, messages: ['Choose at least one service'] }; }

  showOwner = true;
  replaceOwnerControl() { this.ownerFormA.setControl('answer', new FormControl('yes')); }
  radioOwner = new URL(window.location.href).searchParams.get('radio-owner') ?? '';
  ownerFormA = new FormGroup({ answer: new FormControl('') });
  ownerFormB = new FormGroup({ answer: new FormControl('') });
  ownerA = { key: 'answer', errors: null, group: this.ownerFormA, config: { id: 'owner-a', key: 'answer', legend: 'First answer' }, items: [
    { id: 'owner-a-yes', focusOn: 'owner-a-yes', name: 'answer', value: 'yes', label: 'First yes' },
    { id: 'owner-a-no', focusOn: 'owner-a-no', name: 'answer', value: 'no', label: 'First no' }
  ] };
  ownerB = { key: 'answer', errors: null, group: this.ownerFormB, config: { id: 'owner-b', key: 'answer', legend: 'Second answer' }, items: [
    { id: 'owner-b-yes', focusOn: 'owner-b-yes', name: 'answer', value: 'yes', label: 'Second yes' },
    { id: 'owner-b-no', focusOn: 'owner-b-no', name: 'answer', value: 'no', label: 'Second no' }
  ] };
  form = new FormGroup({ notes: new FormControl(''), other: new FormControl(''), missing: new FormControl(''), choices: new FormControl<string[]>([]), directCheckbox: new FormControl(false), answer: new FormControl(''), standaloneAnswer: new FormControl(''), document: new FormControl('') });
  notes = { id: 'notes', key: 'notes', label: 'Notes', hint: 'Notes help', rows: 3 };
  otherNotes = { id: 'other', key: 'other', label: 'Other notes', hint: '', rows: 3 };
  missingHintNotes = { id: 'missing', key: 'missing', label: 'No hint', rows: 3 };
  choices = { id: 'choices', name: 'choices', label: 'Choices', hint: 'Choose any', rows: 2 };
  items = [{ id: 'first', value: 'first', label: 'First choice' }, { id: 'second', value: 'second', label: 'Second choice' }];
  directCheckbox = { id: 'direct-checkbox', focusOn: 'direct-checkbox', value: 'directCheckbox', name: 'directCheckbox', label: 'Standalone choice', isPageHeading: false, classes: '' };
  radios = { key: 'answer', group: this.form, config: { id: 'answer', key: 'answer', legend: 'Answer', hint: 'Choose one' }, errors: null,
    items: [{ id: 'yes', name: 'answer', value: 'yes', label: 'Yes' }, { id: 'no', name: 'answer', value: 'no', label: 'No' }] };
  singleRadio = { id: 'standalone', name: 'standaloneAnswer', value: 'yes', label: 'Standalone yes', focusOn: 'standalone-yes' };
  file = { id: 'document', name: 'document', label: 'Document', hint: 'Choose a synthetic document' };
  error = { isInvalid: false, messages: [] as string[] };
  configuredNotesError = { isInvalid: false, messages: [] as string[] };
  configuredPriorityError = { isInvalid: false, messages: [] as string[] };
  toggleConfiguredErrors() {
    this.configuredErrorsVisible = !this.configuredErrorsVisible;
    this.configuredNotesError = this.configuredErrorsVisible
      ? { isInvalid: true, messages: ['Enter notes'] }
      : { isInvalid: false, messages: [] };
    this.configuredPriorityError = this.configuredErrorsVisible
      ? { isInvalid: true, messages: ['Choose a priority'] }
      : { isInvalid: false, messages: [] };
  }
  clearErrors() { this.error = { isInvalid: false, messages: [] }; }
  emptyErrors() { this.error = { isInvalid: true, messages: [] }; }
  showErrors() { this.error = { isInvalid: true, messages: ['Required'] }; }
}
export function startGovControlsGallery() {
  return bootstrapApplication(GovControlsGallery, { providers: [importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }))] });
}
