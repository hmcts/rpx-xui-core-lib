import { initDialog } from '../../helpers/init-dialog-helper';
import { ChangeDetectorRef, Component, ElementRef, Input, OnDestroy, OnInit, QueryList, ViewChildren } from '@angular/core';
import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { plainToClassFromExist } from 'class-transformer';
import { Subscription } from 'rxjs';
import { FieldType } from '../../../domain/definition/field-type.model';

import { CaseField } from '../../../domain/definition/case-field.model';
import { Profile } from '../../../domain/profile/profile.model';
import { FieldsUtils } from '../../../services/fields/fields.utils';
import { FormValidatorsService } from '../../../services/form/form-validators.service';
import { ProfileNotifier } from '../../../services/profile/profile.notifier';
import { RemoveDialogComponent } from '../../dialogs/remove-dialog/remove-dialog.component';
import { AbstractFieldWriteComponent } from '../base-field/abstract-field-write.component';

type CollectionItem = {
  uid: string;
  caseField: CaseField;
  item: unknown;
  prefix: string;
  index: number;
  container: FormGroup & { component?: { idPrefix: string } };
};

const NON_LABELABLE_COLLECTION_ITEM_TYPES = new Set([
  'Complex', 'Collection', 'YesOrNo', 'FixedRadioList', 'DynamicRadioList',
  'MultiSelectList', 'DynamicMultiSelectList', 'RichTextArea'
]);

@Component({
  selector: 'ccd-write-collection-field',
  templateUrl: './write-collection-field.html',
  styleUrls: ['./collection-field.scss'],
  standalone: false
})
export class WriteCollectionFieldComponent extends AbstractFieldWriteComponent implements OnInit, OnDestroy {
  private static readonly SCROLL_OFFSET_PX = -150;

  @Input()
  public caseFields: CaseField[] = [];

  public formArray: FormArray & { caseField?: CaseField };

  public profile: Profile;
  public profileSubscription: Subscription;

  @ViewChildren('collectionItem')
  private readonly items: QueryList<ElementRef>;
  public readonly collItems: CollectionItem[] = [];
  private collectionItemUidCounter = 0;

  constructor(private readonly dialog: MatDialog,
    private readonly profileNotifier: ProfileNotifier,
    private readonly cdRef: ChangeDetectorRef
  ) {
    super();
  }

  public ngOnInit(): void {
    if (!this.isExpanded) { // meaning I am not rendered on the search/workbasket input filter
      this.profileSubscription = this.profileNotifier.profile.subscribe(_ => this.profile = _);
    }
    this.caseField.value = this.caseField.value || [];
    this.formArray = this.registerControl(new FormArray([]), true) as FormArray & { caseField?: CaseField };
    this.formArray['caseField'] = this.caseField;
    this.caseField.value.forEach((item: { value: unknown }, index: number) => {
      const prefix: string = this.buildIdPrefix(index);
      const caseField = this.buildCaseField(item, index);
      caseField.parent = this.caseField
      const container = this.getContainer(index);
      if (this.collItems.length <= index) {
        this.collItems.length = index + 1;
      }
      this.collItems[index] = { uid: this.createCollectionItemUid(), caseField, item, prefix, index, container };
    });
  }

  public ngOnDestroy(): void {
    if (this.profileSubscription) {
      this.profileSubscription.unsubscribe();
    }
  }

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public buildCaseField(item: any, index: number, isNew = false): CaseField {
    /**
     * What follow is code that makes me want to go jump in the shower!
     * Basically, we land in here repeatedly because of the binding, and
     * this is what appears to be happening:
     *   1. this.formArray contains no controls at all.
     *      this.formArray.value = [];
     *   2. this.formArray contains a FormGroup, which contains a single
     *      FormControl with the id 'code'.
     *      this.formArray.value = [{ code: null }]
     *   3. this.formArray contains what is being set up below.
     *      this.formArray.value = [{ code: null, id: null, value: { code: null } }]
     *   4, 5, 6, etc - the same as 3.
     */
    let group: FormGroup;
    if (this.formArray && (index < this.formArray.length)) {
      group = this.formArray.at(index) as FormGroup;
    } else {
      group = new FormGroup({});
    }

    let value;
    if (this.isCollectionOfSimpleType(this.caseField)) {
      value = group.get('value') as FormControl;
      if (!value) {
        value = new FormControl(item.value);
        // Now add the value FormControl to the outer group.
        group.addControl('value', value);
      }
    } else {
      value = group.get('value') as FormGroup;
      if (!value) {
        value = new FormGroup({});
        for (const key of Object.keys(group.controls)) {
          value.addControl(key, group.get(key));
          // DON'T remove the control for this key from the outer group or it
          // goes awry. So DON'T uncomment the below line!
          // group.removeControl(key);
        }
        // Now add the value FormGroup to the outer group.
        group.addControl('value', value);
      }
    }
    let id = group.get('id') as FormControl;
    // If we're not in scenario 3, above, we need to do some jiggery pokery
    // and set up the id and value controls.
    // Also set up an id control if it doesn't yet exist.
    if (!id) {
      id = new FormControl(item.id);
      group.addControl('id', id);
    }

    /**
     * Again, very sorry. I've not found a better way to produce the
     * output needed for what needs to be sent to the server yet.
     */

    // Now, add the outer group to the array (or replace it).
    if (index < this.formArray.length) {
      this.formArray.setControl(index, group);
    } else {
      this.formArray.push(group);
    }

    // Now set up the CaseField and validation.
    let cfid: string;
    if (value instanceof FormControl) {
      cfid = 'value';
    } else {
      cfid = index.toString();
    }

    // isNew:
    const cf: CaseField = this.newCaseField(cfid, item, index, isNew);
    FormValidatorsService.addValidators(cf, value);
    FieldsUtils.addCaseFieldAndComponentReferences(value, cf, this);
    return cf;
  }

  public buildIdPrefix(index: number): string {
    const prefix = `${this.idPrefix}${this.caseField.id}_`;
    return `${prefix}${index}_`;
  }

  public isSearchFilter(): boolean {
    return this.isInSearchBlock && this.collItems.length > 0;
  }

  public addItem(doScroll: boolean): void {
    // Manually resetting errors is required to prevent `ExpressionChangedAfterItHasBeenCheckedError`
    this.formArray.setErrors(null);
    let item: { value: unknown; id?: string } = { value: null };

    if (this.isCollectionDynamic()) {
      item = { ...this.caseField.value[this.caseField.value.length - 1] };
      const key: number = Number(item['id'][item['id'].length - 1]) + 1;
      item.id = item['id'].replace(/.$/, key.toString());
    }
    this.caseField.value.push(item);
    const index = this.caseField.value.length - 1;
    const caseField: CaseField = this.buildCaseField(item, index, true);
    caseField.parent = this.caseField;
    const prefix = this.buildIdPrefix(index);
    const container = this.getContainer(index);
    this.collItems.push({ uid: this.createCollectionItemUid(), caseField, item, index, prefix, container });

    // Update DOM required after pushing a new item to do the next steps (i.e. scrolling and focusing)
    this.cdRef.detectChanges();

    if (doScroll) {
      this.focusLastItem(true);
      this.scrollToCollectionItem(`${this.buildIdPrefix(index)}${index}_collection`);
    } else {
      this.focusLastItem();
    }
  }

  private scrollToCollectionItem(targetId: string): void {
    const target = document.getElementById(targetId);
    if (!target) {
      return;
    }

    const targetTop = target.getBoundingClientRect().top + window.pageYOffset + WriteCollectionFieldComponent.SCROLL_OFFSET_PX;
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  }

  private isCollectionDynamic(): boolean {
    if (!this.caseField.field_type || !this.caseField.field_type.collection_field_type) {
      return false;
    }
    return this.caseField.field_type.collection_field_type.id === 'DynamicRadioList';
  }

  private newCaseField(id: string, item: { value: unknown }, index: number, isNew = false) {
    const isNotAuthorisedToUpdate = !isNew && this.isNotAuthorisedToUpdate(index);

    const fieldType = plainToClassFromExist(new FieldType(), this.caseField.field_type.collection_field_type);
    if (fieldType.complex_fields) {
      fieldType.complex_fields
        .filter((cf: CaseField) => !!cf.show_condition)
        .map((cf: CaseField) => cf.hidden = true);
    }

    // Remove the bit setting the hidden flag here as it's an item in the array and
    // its hidden state isn't independently re-evaluated when the form is changed.
    return plainToClassFromExist(new CaseField(), {
      id,
      field_type: fieldType,
      display_context: isNotAuthorisedToUpdate ? 'READONLY' : this.caseField.display_context,
      value: item.value,
      label: null,
      acls: this.caseField.acls
    });
  }

  private getContainer(index: number): FormGroup & { component?: { idPrefix: string } } {
    const value = this.formArray.at(index).get('value');
    if (value instanceof FormGroup) {
      return value;
    } else {
      return this.formArray.at(index) as FormGroup;
    }
  }

  private focusLastItem(preventScroll = false) {
    const root = this.items.last?.nativeElement as HTMLElement | undefined;
    if (!root) {
      return;
    }

    const controls = Array.from(root.querySelectorAll<HTMLElement>('.form-control'));
    const focusTarget = controls.find(control => {
      if (!(control instanceof HTMLInputElement)) {
        return true;
      }
      const type = (control.type || '').toLowerCase();
      return type !== 'radio';
    });

    if (focusTarget) {
      focusTarget.focus({ preventScroll });
    }
  }

  private removeItem(index: number): void {
    this.collItems.splice(index, 1);
    this.resetIds(index);
    this.caseField.value.splice(index, 1);
    this.formArray.removeAt(index);
    this.cdRef.detectChanges();
  }

  public trackByCollectionItem(_: number, item: CollectionItem): string {
    return item.uid;
  }

  private createCollectionItemUid(): string {
    return `collection-item-${this.collectionItemUidCounter++}`;
  }

  private resetIds(index: number): void {
    for (let i = index; i < this.collItems.length; i++) {
      const counter = i + 1;
      if (this.collItems[i].index && this.collItems[i].index === counter) {
        this.collItems[i].index = i;
      }

      if (this.collItems[i].caseField && this.collItems[i].caseField.id
        && this.collItems[i].caseField.id === counter.toString()) {
        this.collItems[i].caseField.id = i.toString();
      }

      const previousPrefix = this.buildIdPrefix(counter);
      const nextPrefix = this.buildIdPrefix(i);
      const idPrefix1 = this.collItems[i].prefix ? this.collItems[i].prefix.replace(previousPrefix, nextPrefix) : '';
      const idPrefix1Current = idPrefix1.replace(nextPrefix, previousPrefix);

      if (this.collItems[i].prefix && this.collItems[i].prefix === idPrefix1Current) {
        this.collItems[i].prefix = idPrefix1;
      }

      const idPrefixAvailable = !!this.collItems[i].container?.['component']?.idPrefix;

      const idPrefix2 = idPrefixAvailable ?
        this.collItems[i].container['component'].idPrefix.replace(previousPrefix, nextPrefix) : '';
      const idPrefix2current = idPrefix2.replace(nextPrefix, previousPrefix);

      if (idPrefixAvailable && this.collItems[i].container['component'].idPrefix === idPrefix2current) {
        this.collItems[i].container['component'].idPrefix = idPrefix2;
      }
    }
  }

  public itemLabel(index: number) {
    if (index) {
      return `${this.caseField.label} ${index + 1}`;
    }
    return this.caseField.label;
  }

  public isNotAuthorisedToCreate() {
    if (this.isExpanded) {
      return false;
    }
    return !this.getCollectionPermission(this.caseField, 'allowInsert');
  }

  public getCollectionPermission(field: CaseField, type: string) {
    const collectionParameter = field.display_context_parameter
      ?.split('#')
      .find(item => item.startsWith('COLLECTION('));
    return collectionParameter?.includes(type) ?? false;
  }

  public collectionItemLabelTargetId(caseField: CaseField, prefix: string): string | null {
    const type = caseField.field_type?.type;
    if (!type || NON_LABELABLE_COLLECTION_ITEM_TYPES.has(type)) {
      return null;
    }

    const id = `${prefix}${caseField.id}`;
    if ((type === 'Date' || type === 'DateTime') && !caseField.dateTimeEntryFormat) {
      return `${id}-day`;
    }
    if (type === 'Date' || type === 'DateTime') {
      return `${id}-input`;
    }
    return id;
  }

  public isNotAuthorisedToUpdate(index: number) {
    if (this.isExpanded) {
      return false;
    }
    // Was reassesed as part of EUI-3505. There is still a caveat around CRD, but that was deemed an unlikely scenario
    const id = this.getControlIdAt(index);
    if (id) {
      if (!!this.profile.user && !!this.profile.user.idam) {
        const updateRole = this.profile.user.idam.roles.find(role => this.hasUpdateAccess(role));
        return !updateRole;
      }
    }
    return false;
  }

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public hasUpdateAccess(role: any): boolean {
    return !!this.caseField.acls.find(acl => acl.role === role && acl.update === true);
  }

  public isNotAuthorisedToDelete(index: number) {
    if (this.isExpanded) {
      return false;
    }
    // Should be able to delete if creating a case even if "D" is absent, hence:
    const id = this.getControlIdAt(index);
    return !!id && !this.getCollectionPermission(this.caseField, 'allowDelete');
  }

  public openModal(i: number) {
    const dialogConfig = initDialog();

    const dialogRef = this.dialog.open(RemoveDialogComponent, dialogConfig);

    dialogRef.afterClosed().subscribe(result => {
      if (result === 'Remove') {
        this.removeItem(i);
      }
    });
  }

  /**
   * Applied full solution as part of EUI-3505
   */
  private getControlIdAt(index: number): string {

    // this.formArray contains [ FormGroup( id: FormControl, value: FormGroup ), ... ].
    // Here, we need to get the value of the id FormControl.
    const group: FormGroup = this.formArray.at(index) as FormGroup;
    const control: FormControl = group.get('id') as FormControl;
    return control ? control.value : undefined;
  }

  private isCollectionOfSimpleType(caseField: CaseField) {
    const notSimple = ['Collection', 'Complex'];
    return notSimple.indexOf(caseField.field_type.collection_field_type.type) < 0;
  }
}
