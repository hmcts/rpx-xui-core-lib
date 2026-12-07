import { JsonPipe } from '@angular/common';
import { Component, importProvidersFrom } from '@angular/core';
import { FormArray, FormGroup } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { FindServiceModule } from '@hmcts/rpx-xui-core-lib/ui/find-service';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { type FilterConfigOption, type FilterFieldConfig } from '@hmcts/rpx-xui-core-lib/ui/search-location';

const serviceOptions: FilterConfigOption[] = [
  { key: 'family', label: 'Family' },
  { key: 'civil-enforcement', label: 'Civil enforcement' },
  { key: 'all', label: 'All services', selectAll: true },
  { key: 'civil-damages', label: 'Civil damages' },
];

@Component({
  selector: 'core-test-host',
  imports: [JsonPipe, FindServiceModule],
  template: `
    <main>
      <h1>Service selection</h1>
      <xuilib-find-service [field]="field" [form]="form" serviceTitle="Choose services"
        [disabled]="disabled" (serviceFieldChanged)="changes = changes + 1"></xuilib-find-service>
      <button type="button" (click)="disabled = true">Disable service search</button>
      <pre data-testid="services-value">{{ form.get('services')?.value | json }}</pre>
      <output data-testid="services-changes">{{ changes }}</output>
    </main>
  `,
})
class ServiceSelectionGallery {
  readonly form = new FormGroup({ services: new FormArray([]) });
  readonly field: FilterFieldConfig;
  disabled: boolean | null;
  changes = 0;

  constructor() {
    const params = new URLSearchParams(window.location.search);
    const single = params.get('mode') === 'single';
    this.field = {
      name: 'services', type: 'find-service', minSelected: 0, maxSelected: single ? 1 : 10,
      enableAddButton: !single, options: serviceOptions.map(option => ({ ...option })),
    };
    this.disabled = params.get('disabled') === 'false' ? false : null;
  }
}

export function startServiceSelectionGallery() {
  return bootstrapApplication(ServiceSelectionGallery, { providers: [
    importProvidersFrom(RpxTranslationModule.forRoot({
      baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false,
    })),
  ] });
}
