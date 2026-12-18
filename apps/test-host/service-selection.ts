import { JsonPipe } from '@angular/common';
import { Component, importProvidersFrom } from '@angular/core';
import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { FindServiceModule } from '@hmcts/rpx-xui-core-lib/ui/find-service';
import { SearchServiceModule } from '@hmcts/rpx-xui-core-lib/ui/search-service';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { type FilterConfigOption, type FilterFieldConfig } from '@hmcts/rpx-xui-core-lib/ui/search-location';

const serviceOptions: FilterConfigOption[] = [
  { key: 'family', label: 'Family' },
  { key: 'civil-enforcement', label: 'Civil enforcement' },
  { key: 'all', label: 'All services', selectAll: true },
  { key: 'civil-damages', label: 'Civil damages' },
];

const alphaService = { key: 'alpha', label: 'Alpha service' };
const preselectedServiceOptions: FilterConfigOption[] = [
  alphaService,
  { key: 'civil', label: 'Civil Money Claims' },
  { key: 'family', label: 'Family Public Law' },
];

@Component({
  selector: 'core-test-host',
  imports: [JsonPipe, FindServiceModule, SearchServiceModule],
  template: `
    <main>
      <h1>Service selection</h1>
      @if (preselectedSearchMode) {
        <label for="core-direct-service-search">Search services</label>
        <exui-search-service inputId="core-direct-service-search" [options]="preselectedServiceOptions"
          [selectedOptions]="preselectedServices.value" [showAutocomplete]="true" [(searchTerm)]="directSearchTerm"
          (optionChanged)="selectPreselectedService($event)" />
        <pre data-testid="services-value">{{ preselectedServices.value | json }}</pre>
      } @else if (directSearchMode) {
        <label for="core-direct-service-search">Search service</label>
        <exui-search-service inputId="core-direct-service-search" [options]="serviceOptions"
          [selectedOptions]="noSelectedServices" [showAutocomplete]="true" [(searchTerm)]="directSearchTerm" />
      } @else {
      <form (submit)="submit($event)">
        <xuilib-find-service [field]="field" [form]="form" serviceTitle="Choose services"
          [disabled]="disabled" [formSubmissionEvent$]="formSubmissionEvent$"
          (serviceFieldChanged)="changes = changes + 1"></xuilib-find-service>
        <button type="button" (click)="disabled = true">Disable service search</button>
        <button type="button" (click)="enableServiceSearch()">Enable service search</button>
        <button type="submit">Submit services</button>
      </form>
      <pre data-testid="services-value">{{ form.get('services')?.value | json }}</pre>
      <output data-testid="services-changes">{{ changes }}</output>
      }
    </main>
  `,
})
class ServiceSelectionGallery {
  readonly form = new FormGroup({ services: new FormArray([]) });
  readonly formSubmissionEvent$ = new Subject<void>();
  readonly serviceOptions = serviceOptions;
  readonly noSelectedServices: FilterConfigOption[] = [];
  readonly directSearchMode = new URLSearchParams(window.location.search).has('directSearch');
  readonly preselectedSearchMode = new URLSearchParams(window.location.search).get('directSearch') === 'preselected';
  readonly preselectedServiceOptions = preselectedServiceOptions;
  readonly preselectedServices = new FormControl<FilterConfigOption[]>([alphaService], { nonNullable: true });
  directSearchTerm = '';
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

  selectPreselectedService(service: FilterConfigOption): void {
    const selected = this.preselectedServices.value;
    if (service && !selected.some(option => option.key === service.key)) {
      this.preselectedServices.setValue([...selected, service]);
    }
    this.directSearchTerm = '';
  }

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.formSubmissionEvent$.next();
  }

  enableServiceSearch(): void {
    this.disabled = false;
  }
}

export function startServiceSelectionGallery() {
  return bootstrapApplication(ServiceSelectionGallery, { providers: [
    importProvidersFrom(RpxTranslationModule.forRoot({
      baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false,
    })),
  ] });
}
