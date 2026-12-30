import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { AddressService } from '@hmcts/rpx-xui-core-lib/address/lookup';
import { WriteAddressFieldComponent } from './write-address-field.component';
import { WriteAddressInputsComponent } from './write-address-inputs.component';

@NgModule({
  declarations: [WriteAddressFieldComponent, WriteAddressInputsComponent],
  imports: [CommonModule, ReactiveFormsModule],
  providers: [AddressService],
  exports: [WriteAddressFieldComponent, WriteAddressInputsComponent],
})
export class WriteAddressModule {}
