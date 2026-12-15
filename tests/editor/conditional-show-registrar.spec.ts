import { describe, expect, it } from 'vitest';
import { ConditionalShowRegistrarService, type ConditionalShowFormDirective } from '@hmcts/rpx-xui-core-lib/case/editor-source';

export const registered = true;

describe('ConditionalShowRegistrarService migration contract', () => {
  it('registers each conditional-show directive', () => {
    const service = new ConditionalShowRegistrarService();
    const first = { caseField: { id: 'first' } } as unknown as ConditionalShowFormDirective;
    const second = { caseField: { id: 'second' } } as unknown as ConditionalShowFormDirective;

    service.register(first);
    service.register(second);

    expect(service.registeredDirectives).toHaveLength(2);
    expect(service.registeredDirectives).toEqual([first, second]);
  });

  it('clears registered directives on reset', () => {
    const service = new ConditionalShowRegistrarService();
    const directive = { caseField: { id: 'first' } } as unknown as ConditionalShowFormDirective;

    service.register(directive);
    service.reset();

    expect(service.registeredDirectives).toEqual([]);
  });
});
