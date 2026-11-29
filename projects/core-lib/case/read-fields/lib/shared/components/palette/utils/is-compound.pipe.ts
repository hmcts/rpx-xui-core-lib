import { Pipe, PipeTransform } from '@angular/core';
import { CaseField, FieldTypeEnum } from '@hmcts/rpx-xui-core-lib/case/notifier';

@Pipe({
  name: 'ccdIsCompound',
  standalone: false
})
export class IsCompoundPipe implements PipeTransform {

  private static readonly COMPOUND_TYPES: FieldTypeEnum[] = [
    'Complex',
    'Label',
    'AddressGlobal',
    'AddressUK',
    'AddressGlobalUK',
    'CasePaymentHistoryViewer',
    'CaseHistoryViewer',
    'Organisation',
    'WaysToPay',
    'ComponentLauncher',
    'FlagLauncher',
    'CaseFlag'
  ];

  private static readonly EXCLUDE: string[] = [
    'CaseLink',
    'JudicialUser',
    'StaffUser'
  ];

  public transform(field: CaseField): boolean {
    if (!field || !field.field_type || !field.field_type.type) {
      return false;
    }

    if (IsCompoundPipe.COMPOUND_TYPES.indexOf(field.field_type.type) !== -1) {
      if (IsCompoundPipe.EXCLUDE.indexOf(field.field_type.id) !== -1) {
        return false;
      }
      return true;
    }

    return false;
  }
}
