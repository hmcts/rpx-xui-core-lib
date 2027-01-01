import { CommonModule } from '@angular/common';
import { Component, importProvidersFrom, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { AddressMessageEnum, type AddressModel, AddressService, WriteAddressModule } from '@hmcts/rpx-xui-core-lib/ui/address';
import { HmctsErrorSummaryModule, type HmctsErrorMessage } from '@hmcts/rpx-xui-core-lib/ui/hmcts-error-summary';

@Component({
  selector: 'core-test-host',
  imports: [CommonModule, ReactiveFormsModule, WriteAddressModule, HmctsErrorSummaryModule],
  template: `<main><h1>Address lookup</h1>
    @if (lookupTargetId) {
      <xuilib-hmcts-error-summary [errorMessages]="addressErrors" header="There is a problem" />
    }
    <xuilib-write-address-field [formGroup]="form" [internationalMode]="true" [startedInternational]="startedInternational" [isInternational]="isInternational"
      (internationalModeStart)="startedInternational = true" (ukAddressOptionSelected)="isInternational = $event"
      [submissionAttempted]="submissionAttempted" [lookupTargetId]="lookupTargetId"
      (canSelectAddress)="selectable = $event" (resetSubmission)="resetSubmission()" (postcodeOptionSelected)="selectedCount = selectedCount + 1" />
    @if (lookupTargetId) {
      <button type="button" (click)="validateAddressSelection()">Continue</button>
    }
    <output data-testid="address-value">{{ form.get('address')?.value | json }}</output>
    <output data-testid="selected-count">{{ selectedCount }}</output>
    <output data-testid="reset-count">{{ resetCount }}</output>
    <output data-testid="address-selectable">{{ selectable }}</output>
  </main>`,
})
class AddressGallery {
  readonly form = new FormGroup({ address: new FormGroup({
    addressLine1: new FormControl(null), addressLine2: new FormControl(null), addressLine3: new FormControl(null),
    postTown: new FormControl(null), county: new FormControl(null), postCode: new FormControl(null), country: new FormControl(null),
  }) });
  selectedCount = 0;
  resetCount = 0;
  selectable = false;
  startedInternational = false;
  isInternational?: boolean;
  readonly lookupTargetId = new URLSearchParams(window.location.search).has('summary') ? 'addressLookup' : undefined;
  addressErrors: HmctsErrorMessage[] = [];
  submissionAttempted = false;

  validateAddressSelection(): void {
    if (!this.lookupTargetId || this.selectedCount > 0 || this.startedInternational) return;
    this.addressErrors = [{
      id: this.selectable ? 'selectAddress' : this.lookupTargetId,
      message: this.selectable ? AddressMessageEnum.SELECT_ADDRESS : AddressMessageEnum.NO_POSTCODE_SELECTED,
    }];
    this.submissionAttempted = true;
  }

  resetSubmission(): void {
    this.resetCount += 1;
    this.submissionAttempted = false;
  }
}

@Component({
  selector: 'core-test-host',
  imports: [WriteAddressModule],
  template: `<main><h1>Manual address inputs</h1>
    <button type="button" (click)="submissionAttempted = !submissionAttempted">Toggle address errors</button>
    <button type="button" (click)="international = !international">Toggle international address</button>
    <xuilib-write-address-inputs [formGroup]="form" [isInternational]="international"
      [submissionAttempted]="submissionAttempted" />
  </main>`,
})
class AddressInputsGallery {
  readonly form = new FormGroup({
    address: new FormGroup({
      addressLine1: new FormControl('', Validators.required),
      addressLine2: new FormControl(''),
      addressLine3: new FormControl(''),
      postTown: new FormControl('', Validators.required),
      county: new FormControl(''),
      postCode: new FormControl('', Validators.required),
      country: new FormControl('', Validators.required),
    }),
  });
  submissionAttempted = false;
  international = false;
}

@Component({
  selector: 'core-test-host',
  imports: [CommonModule],
  template: `<main><h1>Postcode service</h1>
    <button type="button" (click)="lookupAddress()">Lookup address</button>
    <output data-testid="postcode-service-state">{{ state() }}</output>
    <output data-testid="postcode-service-value">{{ addresses() | json }}</output>
  </main>`,
})
class PostcodeServiceGallery {
  readonly state = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly addresses = signal<AddressModel[] | null>(null);
  private readonly addressService = inject(AddressService);

  lookupAddress(): void {
    this.state.set('loading');
    this.addressService.getAddressesForPostcode('AB12CD').subscribe({
      next: addresses => {
        this.addresses.set(addresses);
        this.state.set('ready');
      },
      error: () => {
        this.addresses.set(null);
        this.state.set('error');
      },
    });
  }
}

export function startAddressGallery() {
  if (new URLSearchParams(window.location.search).get('service') === '1') {
    return bootstrapApplication(PostcodeServiceGallery, { providers: [provideHttpClient(), AddressService] });
  }
  if (new URLSearchParams(window.location.search).get('inputs') === '1') {
    return bootstrapApplication(AddressInputsGallery);
  }
  return bootstrapApplication(AddressGallery, {
    providers: [
      provideHttpClient(),
      importProvidersFrom(WriteAddressModule, RpxTranslationModule.forRoot({
        baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false,
      })),
      AddressService,
    ],
  });
}
