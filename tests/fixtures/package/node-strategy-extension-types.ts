import { Strategy } from '@hmcts/rpx-xui-core-lib/node/server/auth';
import { type XuiLogger } from '@hmcts/rpx-xui-core-lib/node/server/logging';
import { type Router } from 'express';

export class ConsumerStrategy extends Strategy {
  constructor(router: Router, logger: XuiLogger) {
    super('consumer-extension', router, logger);
  }

  serialize(value: unknown): string | undefined {
    return JSON.stringify(value, this.redactingLogReplacer);
  }

  static marker(): string {
    return this.REDACTED_LOG_VALUE;
  }
}
