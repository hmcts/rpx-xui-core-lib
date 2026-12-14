import { Component, importProvidersFrom } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { WorkbasketFiltersModule, WorkbasketApplyEvent, WorkbasketFilterStorage, WorkbasketInput, WorkbasketJurisdiction, WORKBASKET_ALERTS, WORKBASKET_FILTER_STORAGE, WORKBASKET_INPUT_SOURCE, WORKBASKET_JURISDICTION } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';

const jurisdictions: WorkbasketJurisdiction[] = [{
  id: 'PROBATE',
  name: 'Probate',
  caseTypes: [
    { id: 'Grant', name: 'Grant', states: [{ id: 'Open', name: 'Open', order: 1 }, { id: 'Closed', name: 'Closed', order: 2 }] },
    { id: 'Grant-Review', name: 'Grant review', states: [{ id: 'Review', name: 'Review', order: 1 }] }
  ]
}, {
  id: 'NO_TYPES',
  name: 'No case types',
  caseTypes: []
}, {
  id: 'NO_STATES',
  name: 'No states',
  caseTypes: [{ id: 'NO_STATES_TYPE', name: 'No states available', states: [] }]
}];

const workbasketInputs: WorkbasketInput[] = [{
  label: 'Case reference', order: 1, metadata: true,
  field: { id: 'caseReference', label: 'Case reference', field_type: { id: 'Text', type: 'Text' }, value: '' }
}];

@Component({
  selector: 'core-test-host',
  imports: [WorkbasketFiltersModule],
  template: `<main>
    <h1>Workbasket filters diagnostic</h1>
    <rpx-workbasket-filters [jurisdictions]="jurisdictions" [defaults]="defaults"
      (onApply)="applied = $event" (onReset)="onReset()">
      <ng-template let-inputs>
        <div id="dynamic-inputs" [attr.data-count]="inputs.length">
          <label for="case-reference">{{inputs[0].label}}</label>
          <input id="case-reference" name="caseReference" />
        </div>
      </ng-template>
    </rpx-workbasket-filters>
    <section id="search-result" role="region" aria-live="polite" aria-label="Case results"></section>
    <output data-testid="reset-count">{{resets}}</output>
  </main>`
})
class WorkbasketFiltersGallery {
  readonly jurisdictions = jurisdictions;
  readonly defaults = { jurisdiction_id: 'PROBATE', case_type_id: 'Grant', state_id: 'Open' };
  applied: WorkbasketApplyEvent | null = null;
  resets = 0;

  onReset(): void {
    this.resets += 1;
  }
}

const storage: WorkbasketFilterStorage = {
  getLocalStorage: key => localStorage.getItem(key),
  setLocalStorage: (key, value) => localStorage.setItem(key, value),
  removeLocalStorage: key => localStorage.removeItem(key)
};

declare global {
  interface Window {
    workbasketFiltersFixture: () => {
      applied: WorkbasketApplyEvent | null;
      formValues: Record<string, unknown> | null;
      resets: number;
    };
  }
}

export function startWorkbasketFiltersGallery() {
  return bootstrapApplication(WorkbasketFiltersGallery, {
    providers: [
      provideRouter([{ path: 'workbasket-filters', component: WorkbasketFiltersGallery }]),
      importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })),
      { provide: WORKBASKET_INPUT_SOURCE, useValue: { getWorkbasketInputs: () => of(workbasketInputs) } },
      { provide: WORKBASKET_FILTER_STORAGE, useValue: storage },
      { provide: WORKBASKET_ALERTS, useValue: { isPreserveAlerts: () => false, setPreserveAlerts: () => undefined } },
      { provide: WORKBASKET_JURISDICTION, useValue: { announceSelectedJurisdiction: () => undefined } }
    ]
  }).then(application => {
    const component = application.components[0].instance as WorkbasketFiltersGallery;
    window.workbasketFiltersFixture = () => ({
      applied: component.applied,
      formValues: component.applied?.selected.formGroup instanceof FormGroup
        ? component.applied.selected.formGroup.getRawValue()
        : null,
      resets: component.resets
    });
    return application;
  });
}
