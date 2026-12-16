import { CommonModule } from '@angular/common';
import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { AddressService, WriteAddressModule } from '@hmcts/rpx-xui-core-lib/ui/address';

@Component({
  selector: 'core-test-host',
  imports: [CommonModule, ReactiveFormsModule, WriteAddressModule],
  template: `<main><h1>Address lookup</h1>
    <xuilib-write-address-field [formGroup]="form" [internationalMode]="true" [startedInternational]="startedInternational" [isInternational]="isInternational"
      (internationalModeStart)="startedInternational = true" (ukAddressOptionSelected)="isInternational = $event"
      (canSelectAddress)="selectable = $event" (resetSubmission)="resetCount = resetCount + 1" (postcodeOptionSelected)="selectedCount = selectedCount + 1" />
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

export function startAddressGallery() {
  if (new URLSearchParams(window.location.search).get('inputs') === '1') {
    return bootstrapApplication(AddressInputsGallery);
  }
  return bootstrapApplication(AddressGallery, {
    providers: [provideHttpClient(), importProvidersFrom(WriteAddressModule), AddressService],
  });
}
