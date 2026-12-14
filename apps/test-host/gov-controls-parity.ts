import { CommonModule } from '@angular/common';
import { Component, importProvidersFrom } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { GovCheckboxModule } from '@hmcts/rpx-xui-core-lib/ui/gov-checkbox';
import { GovCheckboxesModule } from '@hmcts/rpx-xui-core-lib/ui/gov-checkboxes';
import { GovTextareaModule } from '@hmcts/rpx-xui-core-lib/ui/gov-textarea';
import { GovRadiosModule } from '@hmcts/rpx-xui-core-lib/ui/gov-radios';

@Component({
  selector: 'core-test-host',
  imports: [CommonModule, ReactiveFormsModule, GovCheckboxModule, GovCheckboxesModule, GovRadiosModule, GovTextareaModule],
  template: `
    <main id="main-content" tabindex="-1" [formGroup]="form">
      <h1>CommonLib control parity</h1>
      <xuilib-gov-uk-radios [options]="radioOptions" [errors]="radioError" />
      <button type="button" (click)="toggleRadioError()">Toggle radio error</button>
      <section aria-label="Request support form" [formGroup]="requestSupportForm">
        <xuilib-gov-uk-textarea [group]="requestSupportForm" [config]="requestNotesConfig" />
        <xuilib-gov-uk-checkboxes [group]="requestSupportForm" [config]="requestNotificationsConfig" [items]="requestNotifications" />
        <xuilib-gov-uk-radios [options]="requestSupportRadioOptions" />
        <label>Preserved value <input [formControl]="requestSupportForm.controls.preserved" /></label>
        <label>Disabled value <input [formControl]="requestSupportForm.controls.disabledField" /></label>
        <output data-testid="request-support-form-value">{{ requestSupportForm.getRawValue() | json }}</output>
      </section>
      <xuilib-gov-checkbox [group]="form" [config]="checkboxConfig" [isChecked]="form.controls.consent.value" />
      <button type="button" (click)="form.disable()">Disable standalone controls</button>
      <button type="button" (click)="form.enable()">Enable standalone controls</button>
      <output data-testid="standalone-form-value">{{ form.getRawValue() | json }}</output>
    </main>
  `
})
class GovControlsParityGallery {
  readonly form = new FormGroup({
    choice: new FormControl('first', { nonNullable: true }),
    consent: new FormControl(false, { nonNullable: true })
  });

  readonly requestSupportForm = new FormGroup({
    notes: new FormControl('Original notes', { nonNullable: true }),
    notifications: new FormControl<string[]>(['sms'], { nonNullable: true }),
    urgency: new FormControl('routine', { nonNullable: true }),
    preserved: new FormControl('preserved', { nonNullable: true }),
    disabledField: new FormControl({ value: 'Unavailable value', disabled: true })
  });

  readonly requestNotesConfig = { id: 'request-support-notes', key: 'notes', label: 'Notes', rows: 3 };
  readonly requestNotificationsConfig = { id: 'request-support-notifications', name: 'notifications', label: 'Notifications', rows: 2 };
  readonly requestNotifications = [
    { id: 'sms-alerts', value: 'sms', label: 'SMS alerts' },
    { id: 'email-alerts', value: 'email', label: 'Email alerts' }
  ];
  readonly requestSupportRadioOptions = {
    key: 'urgency',
    group: this.requestSupportForm,
    config: { id: 'request-support-urgency', key: 'urgency', legend: 'Request urgency', hint: 'Choose a priority.' },
    errors: null,
    items: [
      { id: 'urgent', name: 'urgency', value: 'urgent', label: 'Urgent' },
      { id: 'routine', name: 'urgency', value: 'routine', label: 'Routine' }
    ]
  };

  readonly radioOptions = {
    key: 'choices',
    group: this.form,
    config: { id: 'choices', key: 'choices', legend: 'Preferred route', hint: 'Choose one route.' },
    errors: null,
    items: [
      { id: 'first-route', name: 'choice', value: 'first', label: 'First route' },
      { id: 'second-route', name: 'choice', value: 'second', label: 'Second route' }
    ]
  };

  readonly checkboxConfig = {
    id: 'consent',
    value: 'consent',
    label: 'Email updates',
    name: 'consent',
    hint: 'Receive status updates.',
    focusOn: 'consent-checkbox',
    optional: true
  };

  showRadioError = false;

  get radioError() {
    return this.showRadioError ? { isInvalid: true, messages: ['Choose a route'] } : { isInvalid: false, messages: [] };
  }

  toggleRadioError(): void {
    this.showRadioError = !this.showRadioError;
  }
}

export function startGovControlsParityGallery() {
  return bootstrapApplication(GovControlsParityGallery, {
    providers: [importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }))]
  });
}
