import { Pipe, PipeTransform } from '@angular/core';
import { AbstractControl, FormGroup } from '@angular/forms';

import { plainToClassFromExist } from 'class-transformer';
import { ShowCondition, CaseField, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';

@Pipe({
  name: 'ccdReadFieldsFilter',
  standalone: false
})
export class ReadFieldsFilterPipe implements PipeTransform {

  private static readonly EMPTY_VALUES = [
    undefined,
    null,
    '',
    {}
  ];

  private static readonly ALWAYS_NULL_FIELDS = ['CasePaymentHistoryViewer', 'WaysToPay', 'FlagLauncher', 'ComponentLauncher'];

  private static readonly NESTED_TYPES: Record<string, (field: CaseField, values?: object, checkConditionalShowAgainst?: object) => boolean> = {
    Complex: ReadFieldsFilterPipe?.isValidComplex,
    Collection: ReadFieldsFilterPipe?.isValidCollection
  };

  /**
   * Complex type should have at least on simple field descendant with a value.
   */
  private static isValidComplex(field: CaseField, values?: object, checkConditionalShowAgainst?: object): boolean {
    values = values || {};
    const type = field.field_type;
    const value = ReadFieldsFilterPipe.getValue(field, values);

    const hasChildrenWithValue = type.complex_fields.find(f => {
      const willKeep = ReadFieldsFilterPipe.keepField(f, value as object, true, checkConditionalShowAgainst);
      return willKeep && ReadFieldsFilterPipe.evaluateConditionalShow(f, checkConditionalShowAgainst).hidden !== true;
    });

    return !!hasChildrenWithValue;
  }

  private static isValidCollection(field: CaseField, values?: object, checkConditionalShowAgainst?: object): boolean {
    // if field is collection and it has complex/collection child field; parent field doesnt have value defined
    if (!Array.isArray(field.value) && values && values.hasOwnProperty(field.id)) {
      return true;
    }
    const isNotEmpty = Array.isArray(field.value) && field.value.length > 0;
    if (isNotEmpty && field.field_type.collection_field_type.type === 'Complex') {
      return !!field.value.find((item: { value: unknown }) => {
        const complexField = plainToClassFromExist(new CaseField(), {
          id: field.field_type.collection_field_type.id,
          field_type: field.field_type.collection_field_type,
          value: item.value,
          label: null,
        });
        return ReadFieldsFilterPipe.isValidComplex(complexField, undefined, checkConditionalShowAgainst);
      });
    }
    return isNotEmpty;
  }

  // Preserve Toolkit handling of dynamically shaped field values.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private static isEmpty(value: any): boolean {
    const fieldValue = value?.hasOwnProperty('list_items')  && value?.hasOwnProperty('value') ? value.value : value;
    return  ReadFieldsFilterPipe.EMPTY_VALUES.indexOf(fieldValue) !== -1
      || fieldValue.length === 0;
  }

  private static isCompound(field: CaseField): boolean {
    return !!ReadFieldsFilterPipe.NESTED_TYPES[field.field_type.type];
  }

  private static findAncestorOfType(field: CaseField | undefined, type: string): CaseField | undefined {
    let current = field?.parent;
    while (current) {
      if (current?.field_type?.type === type) {
        return current;
      }
      current = current.parent || undefined;
    }
    return undefined;
  }

  private static getCollectionItemValue(field: CaseField | undefined): object {
    let current = field?.parent;
    while (current) {
      if (current?.field_type?.type === 'Complex' && current?.parent?.field_type?.type === 'Collection') {
        return current.value || {};
      }
      current = current.parent || undefined;
    }
    return {};
  }

  private static getBaseConditionalShowContext(
    formGroup?: FormGroup | AbstractControl,
    values?: object
  ): { checkConditionalShowAgainst: object; formGroupAvailable: boolean } {
    const currentValues = values || {};
    if (!formGroup) {
      return { checkConditionalShowAgainst: currentValues, formGroupAvailable: false };
    }

    return {
      checkConditionalShowAgainst: formGroup.value ? formGroup.parent.getRawValue().data : formGroup,
      formGroupAvailable: true
    };
  }

  private static resolvePrefixedConditionalShowContext(
    checkConditionalShowAgainst: object,
    currentValues: object,
    idPrefix: string
  ): { checkConditionalShowAgainst: object; formGroupAvailable: boolean } {
    const fieldId = idPrefix.substring(0, idPrefix.indexOf('_'));
    if ((checkConditionalShowAgainst as Record<string, unknown>)[fieldId]) {
      return {
        checkConditionalShowAgainst: currentValues,
        formGroupAvailable: false
      };
    }

    return {
      checkConditionalShowAgainst,
      formGroupAvailable: true
    };
  }

  private static resolveCollectionConditionalShowContext(
    complexField: CaseField,
    checkConditionalShowAgainst: object,
    currentValues: object
  ): { checkConditionalShowAgainst: object; formGroupAvailable: boolean } {
    const collectionItemValue = ReadFieldsFilterPipe.getCollectionItemValue(complexField);
    if (Object.keys(collectionItemValue).length > 0) {
      return {
        checkConditionalShowAgainst: { ...collectionItemValue, ...currentValues },
        formGroupAvailable: false
      };
    }

    return {
      checkConditionalShowAgainst: { ...checkConditionalShowAgainst, ...currentValues },
      formGroupAvailable: false
    };
  }

  private static resolveFallbackConditionalShowContext(
    checkConditionalShowAgainst: object,
    currentValues: object
  ): { checkConditionalShowAgainst: object; formGroupAvailable: boolean } {
    return {
      checkConditionalShowAgainst: { ...checkConditionalShowAgainst, ...currentValues },
      formGroupAvailable: false
    };
  }

  private static getConditionalShowContext(
    complexField: CaseField,
    formGroup?: FormGroup | AbstractControl,
    path?: string,
    idPrefix?: string,
    values?: object
  ): { checkConditionalShowAgainst: object; formGroupAvailable: boolean } {
    const currentValues = values || {};
    const baseContext = ReadFieldsFilterPipe.getBaseConditionalShowContext(formGroup, currentValues);
    const checkConditionalShowAgainst = baseContext.checkConditionalShowAgainst;
    const formGroupAvailable = baseContext.formGroupAvailable;

    if (!formGroup || idPrefix === undefined) {
      return { checkConditionalShowAgainst, formGroupAvailable };
    }

    if (idPrefix !== '') {
      if (complexField.parent?.field_type?.type === 'Collection') {
        return { checkConditionalShowAgainst: currentValues, formGroupAvailable: false };
      }
      return ReadFieldsFilterPipe.resolvePrefixedConditionalShowContext(checkConditionalShowAgainst, currentValues, idPrefix);
    }

    if (path === 'parent_value' && ReadFieldsFilterPipe.findAncestorOfType(complexField, 'Collection')) {
      return ReadFieldsFilterPipe.resolveCollectionConditionalShowContext(
        complexField,
        checkConditionalShowAgainst,
        currentValues
      );
    }

    return ReadFieldsFilterPipe.resolveFallbackConditionalShowContext(checkConditionalShowAgainst, currentValues);
  }

  private static cloneFieldWithValue(field: CaseField, values: unknown, index?: number): CaseField {
    const clone = FieldsUtils.cloneObject(field);
    const value = ReadFieldsFilterPipe.getValue(field, values, index);
    if (!ReadFieldsFilterPipe.isEmpty(value)) {
      clone.value = value;
    }
    return clone;
  }

  private static applyDisplayContextAndHidden(
    field: CaseField,
    complexField: CaseField,
    setupHidden: boolean,
    checkConditionalShowAgainst: object,
    formGroupAvailable: boolean,
    path?: string
  ): CaseField {
    if (!field.display_context && FieldsUtils.isValidDisplayContext(complexField.display_context)) {
      field.display_context = complexField.display_context;
    }
    if (setupHidden) {
      ReadFieldsFilterPipe.evaluateConditionalShow(field, checkConditionalShowAgainst, path, formGroupAvailable, complexField.id);
    }
    return field;
  }

  private static isValidCompound(field: CaseField, value?: object, checkConditionalShowAgainst?: object): boolean {
    return ReadFieldsFilterPipe.isCompound(field)
            && ReadFieldsFilterPipe.NESTED_TYPES[field.field_type.type](field, value, checkConditionalShowAgainst);
  }

  private static keepField(field: CaseField, value?: object, ignoreLabels = false, checkConditionalShowAgainst?: object): boolean {
    // We shouldn't ditch labels.
    if (!ignoreLabels && field.field_type.type === 'Label' && (field.label || '').length > 0) {
      return true;
    }
    // We also shouldn't ditch fields that will always come back with a null value.
    if (this.ALWAYS_NULL_FIELDS.indexOf(field.field_type.type) !== -1) {
      return true;
    }

    value = value || {};

    if (ReadFieldsFilterPipe.isCompound(field)) {
      return ReadFieldsFilterPipe.isValidCompound(field, value, checkConditionalShowAgainst);
    }

    return !ReadFieldsFilterPipe.isEmpty(field.value)
      || !ReadFieldsFilterPipe.isEmpty((value as Record<string, unknown>)[field.id]);
  }

  private static getValue(field: CaseField, values: unknown, index?: number): unknown {
    if (ReadFieldsFilterPipe.isEmpty(field.value)) {
      let value: unknown;
      if (index >= 0) {
        value = (values as { value: Record<string, unknown> }[])[index].value[field.id];
      } else {
        value = (values as Record<string, unknown>)[field.id];
      }

      return value;
    }
    return field.value;
  }

  private static removeParentPrefix(condition: string, fieldId: string): string {
    const prefix = `${fieldId}.`;
    // Leave quoted values and metadata intact. Only a comparison's leading field path can be relative.
    return condition.replace(/"(?:\\.|[^"\\])*"|\[[\w.-]+\]|((?:^|AND|OR|\()\s*)([\w.-]+)/g,
      (token, start: string, field: string) => field?.startsWith(prefix) ? start + field.slice(prefix.length) : token);
  }

  private static evaluateConditionalShow(field: CaseField, formValue: object, path?: string,
    formGroupAvailable?: boolean, fieldId?: string): CaseField {
    if (field.display_context === 'HIDDEN') {
      field.hidden = true;
    } else if (field.show_condition) {
      let cond: ShowCondition;
      if (fieldId && field.show_condition.indexOf(`${fieldId}.`) > -1 && !formGroupAvailable && !!Object.keys(formValue).length) {
        cond = ShowCondition.getInstance(ReadFieldsFilterPipe.removeParentPrefix(field.show_condition, fieldId));
      } else {
        cond = ShowCondition.getInstance(field.show_condition);
      }
      if (path) {
        // EXUI-2460 - evaluate with and without path to ensure validity
        field.hidden = !cond.match(formValue, path) ? !cond.match(formValue) : false;
      } else {
        // if no path there is no need to evaluate twice
        field.hidden = !cond.match(formValue);
      }
    } else {
      field.hidden = false;
    }
    return field;
  }

  /**
   * Filter out fields having no data to display and harmonise field values coming parent's value.
   */
  public transform(
    complexField: CaseField, keepEmpty?: boolean, index?: number,
    setupHidden = false, formGroup?: FormGroup | AbstractControl, path?: string, idPrefix?: string): CaseField[] {
    if (!complexField || !complexField.field_type) {
      return [];
    }

    const fields = complexField.field_type.complex_fields || [];
    const values = complexField.value || {};
    const conditionalShowContext = ReadFieldsFilterPipe.getConditionalShowContext(
      complexField,
      formGroup,
      path,
      idPrefix,
      values
    );

    return fields
      .map(f => ReadFieldsFilterPipe.cloneFieldWithValue(f, values, index))
      .map(f => ReadFieldsFilterPipe.applyDisplayContextAndHidden(
        f,
        complexField,
        setupHidden,
        conditionalShowContext.checkConditionalShowAgainst,
        conditionalShowContext.formGroupAvailable,
        path
      ))
      .filter(f => keepEmpty || ReadFieldsFilterPipe.keepField(
        f,
        undefined,
        false,
        conditionalShowContext.checkConditionalShowAgainst
      ));
  }
}
