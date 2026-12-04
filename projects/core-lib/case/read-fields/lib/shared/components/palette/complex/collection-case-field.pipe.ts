import { Pipe, PipeTransform } from '@angular/core';
import { plainToClassFromExist } from 'class-transformer';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import cloneDeep from 'lodash/cloneDeep';
import isEqual from 'lodash/isEqual';

export function collectionCaseField(id: string, label: string, fieldType: CaseField['field_type'], value: CaseField['value']): CaseField {
  return plainToClassFromExist(new CaseField(), {
    id, label, display_context: 'READONLY', value, field_type: fieldType
  });
}

@Pipe({ name: 'collectionCaseField', standalone: true, pure: false })
export class CollectionCaseFieldPipe implements PipeTransform {
  private previous?: Parameters<typeof collectionCaseField>;
  private field: CaseField;

  public transform(id: string, label: string, fieldType: CaseField['field_type'], value: CaseField['value']): CaseField {
    const inputs: Parameters<typeof collectionCaseField> = [id, label, fieldType, value];
    // CCD cells can mutate in place; reference equality would keep stale converted values.
    if (!isEqual(this.previous, inputs)) {
      const field = collectionCaseField(id, label, fieldType, value);
      this.previous = cloneDeep(inputs);
      this.field = field;
    }
    return this.field;
  }
}
