import { Orderable } from '@hmcts/rpx-xui-core-lib/case/notifier';

export class CaseState implements Orderable {
  public id: string;
  public name: string;
  public description: string;
  public order?: number;
}
