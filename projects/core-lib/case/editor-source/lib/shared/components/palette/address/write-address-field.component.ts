import { AfterViewInit, ChangeDetectorRef, Component, OnChanges, OnDestroy, OnInit, QueryList, SimpleChanges, ViewChild, ViewChildren } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AddressValidationConstants } from '../../../commons/address-validation-constants';
import { FocusElementDirective } from '../../../directives/focus-element';
import { AddressModel } from '../../../domain/addresses/address.model';
import { AddressesService } from '../../../services/addresses/addresses.service';
import { StructuredLoggerService } from '../../../services/logging';
import { AbstractFieldWriteComponent } from '../base-field/abstract-field-write.component';
import { WriteComplexFieldComponent } from '../complex/write-complex-field.component';
import { IsCompoundPipe } from '../utils/is-compound.pipe';
import { AddressOption } from './address-option.model';

@Component({
  selector: 'ccd-write-address-field',
  templateUrl: 'write-address-field.html',
  styleUrls: ['write-address-field.scss'],
  standalone: false
})
export class WriteAddressFieldComponent extends AbstractFieldWriteComponent implements OnInit, OnChanges, AfterViewInit, OnDestroy {
  private readonly logger = new StructuredLoggerService();
  private readonly subscriptions = new Subscription();
  private lookup?: Subscription;

  @ViewChild('writeComplexFieldComponent', { static: false })
  public writeComplexFieldComponent: WriteComplexFieldComponent;

  @ViewChildren(FocusElementDirective)
  public focusElementDirectives: QueryList<FocusElementDirective>;

  public static readonly REQUIRED_ERROR_MESSAGE = 'Enter a Postcode';
  public static readonly INVALID_ERROR_MESSAGE = 'Enter a valid Postcode';

  public addressesService: AddressesService;

  public addressFormGroup = new FormGroup({});
  public postcode: FormControl;
  public addressList: FormControl;

  public addressOptions: AddressOption[];

  public errorMessage: string = WriteAddressFieldComponent.REQUIRED_ERROR_MESSAGE;

  public missingPostcode = false;
  public noAddressSelected = false;
  public loadingAddresses = false;
  public lookupFailed = false;

  // Keep the Toolkit constructor dependency for Angular injection and existing callers.
  constructor(addressesService: AddressesService, _isCompoundPipe: IsCompoundPipe,
    private readonly changeDetectorRef?: ChangeDetectorRef) {
    super();
    this.addressesService = addressesService;
  }

  public ngOnInit(): void {
    if (!this.isComplexWithHiddenFields()) {
      this.postcode = new FormControl('', [Validators.required]);
      this.addressFormGroup.addControl('postcode', this.postcode);
      this.subscriptions.add(this.postcode.valueChanges.subscribe(() => this.clearLookup()));
      this.addressList = new FormControl('');
      this.addressFormGroup.addControl('address', this.addressList);
    }

    this.subscriptions.add(this.addressesService.getMandatoryError().subscribe((value: boolean) => {
      this.updateErrorsOnContinue(value);
    }));
  }

  public ngAfterViewInit(): void {
    // Initial visibility depends on the complex child's initialized controls.
    this.changeDetectorRef?.detectChanges();
  }

  public ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  private clearLookup(): void {
    this.lookup?.unsubscribe();
    this.lookupFailed = false;
    this.loadingAddresses = false;
    this.addressOptions = undefined;
    this.noAddressSelected = false;
  }

  public findAddress() {
    this.lookup?.unsubscribe();
    this.lookupFailed = false;
    this.noAddressSelected = false;
    if (!this.postcode.value) {
      this.errorMessage = WriteAddressFieldComponent.REQUIRED_ERROR_MESSAGE;
      this.missingPostcode = true;
    } else if (!this.postcode.value.trim().match(AddressValidationConstants.REGEX_POSTCODE)) {
      this.errorMessage = WriteAddressFieldComponent.INVALID_ERROR_MESSAGE;
      this.missingPostcode = true;
    } else {
      this.missingPostcode = false;
      this.loadingAddresses = true;
      const postcode = this.postcode.value;
      this.caseField.value = null;
      this.addressOptions = [];
      this.lookup = this.addressesService.getAddressesForPostcode(postcode.replace(/\s/g, '').toUpperCase()).subscribe(
        (result) => {
          this.loadingAddresses = false;
          this.changeDetectorRef?.markForCheck();
          result.forEach(
            (address) => {
              this.addressOptions.push(new AddressOption(address, null));
            }
          );
        }, () => {
          this.lookupFailed = true;
          this.loadingAddresses = false;
          this.changeDetectorRef?.markForCheck();
          this.logger.error('An error occurred retrieving addresses for postcode.');
        });
      this.subscriptions.add(this.lookup);
      this.addressList.setValue(undefined);
      this.refocusElement();
    }
  }

  public refocusElement(): void {
    if (this.focusElementDirectives && this.focusElementDirectives.length > 0) {
      this.focusElementDirectives.first.focus();
    }
  }

  public blankAddress() {
    this.clearLookup();
    this.caseField.value = new AddressModel();
    this.setFormValue();
    this.missingPostcode = false;
    this.noAddressSelected = false;
  }

  public isComplexWithHiddenFields() {
    if (this.caseField.isComplex() && this.caseField.field_type.complex_fields
      && this.caseField.field_type.complex_fields.some(cf => cf.hidden === true)) {
      return true;
    }
  }

  public shouldShowDetailFields() {
    if (this.isComplexWithHiddenFields()) {
      return true;
    }
    if (this.isExpanded) {
      return true;
    }
    if (!this.writeComplexFieldComponent || !this.writeComplexFieldComponent.complexGroup) {
      return false;
    }
    const address = this.writeComplexFieldComponent.complexGroup.value;
    let hasAddress = false;
    if (address) {
      Object.keys(address).forEach((key) => {
        if (address[key] !== null) {
          hasAddress = true;
        }
      });
    }
    return hasAddress;
  }

  public addressSelected() {
    this.caseField.value = this.addressList.value;
    this.setFormValue();
    this.noAddressSelected = false;
  }

  public ngOnChanges(changes: SimpleChanges) {
    super.ngOnChanges(changes);
    const change = changes['caseField'];
    if (change) {
      this.setFormValue();
    }
  }

  public buildIdPrefix(elementId: string): string {
    return `${this.idPrefix}_${elementId}`;
  }

  private setFormValue() {
    if (this.writeComplexFieldComponent?.complexGroup) {
      this.writeComplexFieldComponent.complexGroup.setValue(
        this.caseField.value
      );
    }
  }

  private updateErrorsOnContinue(value: boolean): void {
    this.missingPostcode = value && !this.shouldShowDetailFields() && !this.addressOptions;
    this.noAddressSelected = value && !this.shouldShowDetailFields() && !!this.addressOptions;
    this.errorMessage = this.noAddressSelected ? 'Select an address' : this.errorMessage;
  }
}
