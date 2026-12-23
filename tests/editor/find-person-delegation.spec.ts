import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { FindAPersonService, FindPersonComponent, PersonRole } from '@hmcts/rpx-xui-core-lib/ui/find-person';
import type { Person, SearchOptions } from '@hmcts/rpx-xui-core-lib/ui/find-person';

export const registered = true;

describe('FindPerson current CommonLib delegation', () => {
  it('combines judicial and caseworker matches without an assigned user and returns no options for an empty term', async () => {
    const judicial: Person = { id: 'p1', name: 'First Last', email: 'first.last@email.com', domain: PersonRole.JUDICIAL };
    const legal: Person = { id: 'p2', name: 'Second Last', email: 'person@email.com', domain: PersonRole.LEGAL_OPERATIONS };
    const admin: Person = { id: 'p3', name: 'Third Last', email: 'person@email.com', domain: PersonRole.ADMIN };
    const service = new FindAPersonService(null as never, null as never);
    const judicialSearch = vi.spyOn(service, 'find').mockReturnValue(of([judicial]));
    const caseworkerSearch = vi.spyOn(service, 'findCaseworkers').mockReturnValue(of([legal, admin]));
    const delegated = vi.spyOn(service, 'findByPersonRole');

    await TestBed.configureTestingModule({
      declarations: [FindPersonComponent],
      providers: [{ provide: FindAPersonService, useValue: service }]
    }).overrideComponent(FindPersonComponent, { set: { template: '' } }).compileComponents();
    const fixture = TestBed.createComponent(FindPersonComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const options: SearchOptions = { searchTerm: 'ast', userRole: PersonRole.ALL, services: ['IA'], userIncluded: false, assignedUser: undefined };

    expect(await firstValueFrom(component.filter('ast'))).toEqual([judicial, legal, admin]);
    expect(delegated).toHaveBeenCalledWith('ast', PersonRole.ALL, [], 'IA', false, undefined);
    expect(judicialSearch).toHaveBeenCalledWith(options);
    expect(caseworkerSearch).toHaveBeenCalledWith(options);
    delegated.mockClear();
    judicialSearch.mockClear();
    caseworkerSearch.mockClear();
    expect(await firstValueFrom(component.filter(''))).toEqual([]);
    expect(delegated).not.toHaveBeenCalled();
    expect(judicialSearch).not.toHaveBeenCalled();
    expect(caseworkerSearch).not.toHaveBeenCalled();
    fixture.destroy();
  });
});
