import { csp, getContentSecurityPolicy, SECURITY_POLICY, type CspOptions } from '@hmcts/rpx-xui-core-lib/node/server/security';
import { getLogger, type XuiLogger } from '@hmcts/rpx-xui-core-lib/node/server';
import helmet from 'helmet';
import type { RequestHandler } from 'express';

export const handlers: RequestHandler[] = [csp({ defaultCsp: SECURITY_POLICY })];
export const staticHandler: RequestHandler = getContentSecurityPolicy(helmet);
export const logger: XuiLogger = getLogger('consumer:security');
export const customOptions: CspOptions = { defaultCsp: { customApplicationMetadata: true } };

const mutableOptions: NonNullable<Parameters<typeof csp>[0]> = { extraScript: [] };
mutableOptions.extraScript?.push('https://mutable-option.test');
