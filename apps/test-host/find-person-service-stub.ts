import { FindAPersonService } from '@hmcts/rpx-xui-core-lib/ui/find-person';

type FindPersonLookupMethods = Pick<FindAPersonService, 'find' | 'findCaseworkers'>;

export function createFindPersonServiceStub(methods: FindPersonLookupMethods): FindAPersonService {
  const service = Object.create(FindAPersonService.prototype) as FindAPersonService;
  service.find = methods.find;
  service.findCaseworkers = methods.findCaseworkers;
  return service;
}
