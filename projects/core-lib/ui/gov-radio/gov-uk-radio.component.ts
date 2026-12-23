import type { GovUiConfigModel } from '@hmcts/rpx-xui-core-lib/ui/gov-input';
import {ChangeDetectorRef, Component, DoCheck, ElementRef, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewChild} from '@angular/core';
import type {Subscription} from 'rxjs';
import {FormControl, FormGroup} from '@angular/forms';

// Options share a native/Angular group only when they bind the same control.
// Weak ownership retains the name across view recreation without retaining controls.
const controlNames = new WeakMap<FormControl, string>();
let nextControlName = 0;

/*
* Gov Uk Radio state-less  Component responsible for
* displaying radios input and hint
*
* */
@Component({
    selector: 'xuilib-gov-radio',
    templateUrl: './gov-uk-radio.component.html',
    standalone: false
})
export class GovUkRadioComponent implements OnInit, OnChanges, OnDestroy, DoCheck {
  constructor(private readonly changeDetector?: ChangeDetectorRef) { }
  private observedGroup?: FormGroup;
  private groupChanges?: Subscription;
  @Input() public group: FormGroup;
  @Input() public config: GovUiConfigModel;

  public id: string;
  @ViewChild('radioInput', { static: true }) private readonly radioInput: ElementRef<HTMLInputElement>;
  private renderedControl: FormControl;

  public ngDoCheck(): void {
    const control = this.control;
    if (this.renderedControl && this.renderedControl !== control) {
      // The old value accessor can leave its selection on this native input.
      // Match the replacement control before the native group name changes.
      this.radioInput.nativeElement.checked = control.value === this.config.value;
    }
    this.renderedControl = control;
  }

  public get control(): FormControl {
    return this.group.controls[this.config.name] as FormControl;
  }
  protected get inputName(): string {
    const control = this.control;
    let name = controlNames.get(control);
    if (!name) {
      name = `core-gov-radio-${++nextControlName}`;
      controlNames.set(control, name);
    }
    return name;
  }
  /*
   * ngOnInIt
   * needed to manage the focus id if passed on in config
   * si it can focus on element when user clicks on error message in the header.
   **/
  public ngOnInit(): void {
    this.watchGroup();
    const id =  this.config.focusOn ? this.config.focusOn : this.config.value;
    this.config.id = id;
    this.config.classes = this.config.classes ?
      this.config.classes.concat(' govuk-radios__label') : 'govuk-radios__label';
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (changes['group']) this.watchGroup();
  }

  public ngOnDestroy(): void {
    this.groupChanges?.unsubscribe();
  }

  private watchGroup(): void {
    if (!this.group || this.observedGroup === this.group) return;
    this.groupChanges?.unsubscribe();
    this.observedGroup = this.group;
    this.groupChanges = this.group.valueChanges.subscribe(() => this.changeDetector?.markForCheck());
  }

}
