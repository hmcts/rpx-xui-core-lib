import { isFormArray, isFormGroup, ValidatorFn } from '@angular/forms';

export function checkboxesBeCheckedValidator(minRequired = 1): ValidatorFn {
  return function validate(formGroup) {
    if (!isFormGroup(formGroup) && !isFormArray(formGroup)) throw new Error('checkboxesBeCheckedValidator requires a FormGroup or FormArray');
    let checked = 0;

    Object.values(formGroup.controls).forEach(control => {

      if (control.value === true) {
        checked ++;
      }
    });

    if (checked < minRequired) {
      return {
        requireOneCheckboxToBeChecked: true,
      };
    }

    return null;
  };
}
