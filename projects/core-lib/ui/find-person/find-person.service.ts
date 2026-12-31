import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of, zip } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  Caseworker,
  getPersonRole,
  getRoleCategory,
  JudicialUserModel,
  Person,
  PersonRole,
  RoleCategory,
  SearchOptions
} from './models';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';

@Injectable({
  providedIn: 'root'
})
export class FindAPersonService {
  public static caseworkersKey: string = 'caseworkers';
  public userId: string = '';
  public assignedUser: string | string[] = [];
  private readonly requestContexts: { assignedUser: string | string[]; userId: string }[] = [];

  constructor(private readonly http: HttpClient, private readonly sessionStorageService: SessionStorageService) {
  }

  private sessionUserId(): string {
    try {
      const stored = this.sessionStorageService.getItem('userDetails');
      const user = stored ? JSON.parse(stored) as { id?: unknown; uid?: unknown } : null;
      const id = user?.id ?? user?.uid;
      return typeof id === 'string' && id.trim() ? id : '';
    } catch {
      // Unreadable session details must not prevent search or preserve a prior identity.
      return '';
    }
  }

  public find(searchOptions: SearchOptions): Observable<Person[]> {
    this.userId = searchOptions.userIncluded ? '' : this.sessionUserId();
    this.assignedUser = searchOptions.assignedUser ? searchOptions.assignedUser : [];
    let assignedUserToCompare = Array.isArray(this.assignedUser) ? [...this.assignedUser] : this.assignedUser;
    if (typeof(this.assignedUser) === 'string') {
      assignedUserToCompare = [this.assignedUser];
    }
    return this.http.post<Person[]>('/workallocation/findPerson', { searchOptions })
      .pipe(map((judiciary) => judiciary.filter((judge) => !(assignedUserToCompare.includes(judge.id)))));
    // Removed the current user id to fix EUI-8465.
  }

  public findCaseworkers(searchOptions: SearchOptions): Observable<Person[]> {
    // A previous session must never grant the current-user role exception.
    const requestUserId = this.sessionUserId();
    this.userId = requestUserId;
    this.assignedUser = searchOptions.assignedUser ? searchOptions.assignedUser : [];
    const fullServices = searchOptions.services;
    const assignedUser = Array.isArray(this.assignedUser) ? [...this.assignedUser] : this.assignedUser;
    const requestOptions = { ...searchOptions };
    return this.http.post<Caseworker[]>('/workallocation/caseworker/getUsersByServiceName', { services: fullServices, term: searchOptions.searchTerm }).pipe(
      map((caseworkers) => {
        this.requestContexts.push({ assignedUser, userId: requestUserId });
        try {
          return this.searchInCaseworkers(caseworkers, requestOptions);
        } finally {
          this.requestContexts.pop();
        }
      })
    );
  }

  public mapCaseworkers(caseworkers: Caseworker[], roleCategory: RoleCategory): Person[] {
    const context = this.requestContexts.at(-1);
    const userId = context ? context.userId : this.userId;
    const people: Person[] = [];
    caseworkers.forEach((caseworker) => {
      const thisPerson: Person = {
        email: caseworker.email,
        name: `${caseworker.firstName} ${caseworker.lastName}`,
        id: caseworker.idamId,
        // EXUI-4758 - If user has admin role, set domain to admin
        // For more specific domain we need service specific role category (or other technique)
        domain: getPersonRole(caseworker.roleCategories)
        // knownAs can be added if required
      };
      const isCurrentUser = Boolean(userId) && caseworker.idamId === userId;
      if (caseworker.roleCategories.includes(roleCategory) || roleCategory === RoleCategory.ALL || isCurrentUser) {
        people.push(thisPerson);
      }
    });
    return people;
  }

  public searchInCaseworkers(caseworkers: Caseworker[], searchOptions: SearchOptions): Person[] {
    const assignedUser = this.requestContexts.at(-1)?.assignedUser ?? this.assignedUser;
    const roleCategory = getRoleCategory(searchOptions.userRole);
    const searchTerm = searchOptions && searchOptions.searchTerm ? searchOptions.searchTerm.toLowerCase() : '';
    const people = caseworkers ? this.mapCaseworkers(caseworkers, roleCategory) : [];
    const finalPeopleList = people.filter((person) => person && person.name && person.name.toLowerCase().includes(searchTerm));

    if (typeof(assignedUser) === 'string') {
      return finalPeopleList.filter((person) => person && person.id !== assignedUser);
    }
    return finalPeopleList.filter((person) => person && !assignedUser.includes(person.id));
  }

  public findByPersonRole(
    searchTerm: string,
    personRole: PersonRole,
    selectedPersons: Person[],
    services: string,
    userIncluded?: boolean,
    assignedUser?: string | string[]
  ): Observable<Person[]> {
    const searchOptions = (): SearchOptions => ({
      searchTerm,
      userRole: personRole,
      services: [services],
      userIncluded,
      assignedUser
    });

    switch (personRole) {
      case PersonRole.JUDICIAL:
        return this.find(searchOptions()).pipe(map(people => {
          const selectedIds = selectedPersons.map(({ id }) => id);
          return people.filter(({ id }) => !selectedIds.includes(id));
        }));
      case PersonRole.ALL:
        return zip(this.find(searchOptions()), this.findCaseworkers(searchOptions())).pipe(
          map(([judicial, caseworkers]) => judicial.concat(caseworkers))
        );
      case PersonRole.CTSC:
      case PersonRole.LEGAL_OPERATIONS:
      case PersonRole.ADMIN:
      case PersonRole.ENFORCEMENT:
        return this.findCaseworkers(searchOptions());
      default:
        return of([]);
    }
  }

  public searchJudicial(value: string, serviceId: string): Observable<JudicialUserModel[]> {
    return this.http.post<JudicialUserModel[]>('api/prd/judicial/getJudicialUsersSearch',
      { searchString: value, serviceCode: serviceId });
  }
}
