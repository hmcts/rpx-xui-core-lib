import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { AbstractControl, FormArray, FormControl } from '@angular/forms';
import { Subscription } from 'rxjs';

import { AbstractFieldWriteComponent } from '../base-field/abstract-field-write.component';

@Component({
  selector: 'ccd-write-multi-select-list-field',
  templateUrl: './write-multi-select-list-field.html',
  standalone: false
})
export class WriteMultiSelectListFieldComponent extends AbstractFieldWriteComponent implements OnInit, OnDestroy {

  public checkboxes: FormArray;
  private checkboxEvents: Subscription;

  constructor(private readonly changeDetectorRef: ChangeDetectorRef) { super(); }

  public ngOnInit(): void {
    this.checkboxes = new FormArray([]);
    this.checkboxEvents = this.checkboxes.events.subscribe(() => this.changeDetectorRef.markForCheck());

    // Initialise array with existing values
    if (this.caseField.value && Array.isArray(this.caseField.value)) {
      const values: string[] = this.caseField.value;
      values.forEach(value => {
        this.checkboxes.push(new FormControl(value));
      });
    }
    this.registerControl(this.checkboxes, true);
    if (this.caseField.display_context && this.caseField.display_context === 'MANDATORY' && this.caseField.field_type
          && this.caseField.field_type.type === 'MultiSelectList' && this.caseField.field_type.fixed_list_items.length > 0
            && this.checkboxes.controls.length === 0) {
              if (this.caseField.field_type.fixed_list_items[0].code) {
                this.checkboxes.push(new FormControl(this.caseField.field_type.fixed_list_items[0].code));
                this.checkboxes.removeAt(0);
              }
    }
  }

  public ngOnDestroy(): void { this.checkboxEvents?.unsubscribe(); }

  public onCheckChange(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    if (!this.isSelected(value)) {
      // Add a new control in the FormArray
      this.checkboxes.push(new FormControl(value));
    } else {
      // Remove the control form the FormArray
      this.checkboxes.controls.forEach((ctrl: FormControl, i) => {
        if (ctrl.value === value) {
          this.checkboxes.removeAt(i);
          return;
        }
      });
    }
  }

  public isSelected(code: string): AbstractControl {
    if (this.checkboxes && this.checkboxes.controls) {
      return this.checkboxes.controls.find(control => control.value === code);
    }
  }
}
