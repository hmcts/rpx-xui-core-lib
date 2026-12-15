import { Component, inject, importProvidersFrom, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { bootstrapApplication } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter, RouterLink, RouterOutlet } from '@angular/router';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { UserListModule } from '@hmcts/rpx-xui-core-lib/ui/user-list';
import { UserDetailsModule, type User } from '@hmcts/rpx-xui-core-lib/ui/user-details';

const serverPageTwoUser: User = {
  firstName: 'Rory',
  lastName: 'Sample',
  fullName: 'Rory Sample',
  email: 'rory.sample@example.invalid',
  status: 'Active',
  manageUsers: 'Yes',
  resendInvite: false,
};

@Injectable({ providedIn: 'root' })
class UserSelectionState {
  readonly users: User[] = Array.from({ length: new URLSearchParams(window.location.search).get('count') === '51' ? 51 : 55 }, (_, index) => ({
    fullName: index === 0 || index === 50 ? `Demo User ${index + 1}` : `Synthetic User ${index + 1}`,
    email: `user${index + 1}@${index === 0 || index === 50 ? 'example.test' : 'example.invalid'}`,
    status: 'Active',
    ...(index === 0 || index === 50
      ? {
        routerLink: `/coverage/users/user-${index + 1}`,
        routerLinkTitle: `View Demo User ${index + 1}`,
        manageOrganisations: 'No',
        manageUsers: 'Yes',
        manageCases: 'Yes',
        roles: ['pui-caa'],
        resendInvite: false,
      }
      : index === 1 ? { routerLink: '/user-list', routerLinkTitle: 'View user' } : {})
  }));
  selectedUser?: User;
  lastEmittedUser?: User;

  get selectedUserJson() {
    return JSON.stringify(this.selectedUser ?? null);
  }

  get lastEmittedUserJson() {
    return JSON.stringify(this.lastEmittedUser ?? null);
  }
}

@Component({ selector: 'core-test-host', imports: [RouterOutlet], template: '<router-outlet />' })
class UserListGalleryRoot {}

@Component({ selector:'core-user-list-gallery', imports:[UserListModule], template:`<main><h1>User list diagnostic</h1>
<xuilib-user-list [users]="users" [currentPageNumber]="page" [pageTotalSize]="pageTotalSize" (pageChange)="recordPage($event)" (userClick)="onUserSelected($event)" />
@if (serverPaged) { <output data-testid="loaded-user-count">{{users.length}}</output> }
<output data-testid="page">{{page}}</output><output data-testid="selected">{{selected}}</output><output data-testid="selected-user">{{selection.selectedUserJson}}</output><output data-testid="page-events">{{pageEventsText}}</output></main>` })
class UserListGallery {
  readonly selection = inject(UserSelectionState);
  readonly serverPaged = new URLSearchParams(window.location.search).has('serverPaged');
  readonly pageTotalSize = this.serverPaged ? 51 : this.selection.users.length;
  users = this.serverPaged ? [serverPageTwoUser] : this.selection.users;
  page = this.serverPaged ? 2 : 1;
  selected = '';
  pageEvents: number[] = [];
  pageEventsText = '[]';

  onUserSelected(user: User) {
    this.selected = user.fullName ?? '';
    this.selection.selectedUser = user;
    this.selection.lastEmittedUser = user;
  }

  recordPage(page: number) {
    this.page = page;
    this.pageEvents.push(page);
    this.pageEventsText = JSON.stringify(this.pageEvents);
    if (this.serverPaged) {
      this.users = page === 1
        ? this.selection.users.slice(0, 50)
        : [{ ...serverPageTwoUser, status: 'Pending', resendInvite: true }];
    }
  }
}

@Component({ selector: 'core-user-details-gallery', imports: [UserDetailsModule, RouterLink], template: `<main>
  <h1>User details</h1>
  <a data-testid="unknown-user-route" routerLink="/coverage/users/user-999">Open missing user</a>
  @if (selection.selectedUser; as user) {
<xuilib-user-details [user]="user" />
    <output data-testid="selected-user">{{selection.selectedUserJson}}</output>
    <output data-testid="user-click-event">{{selection.lastEmittedUserJson}}</output>
  } @else {
    <p data-testid="details-not-found">User not found</p>
  }
</main>` })
class UserDetailsRoute {
  readonly selection = inject(UserSelectionState);

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      const userId = params.get('userId');
      this.selection.selectedUser = this.selection.users.find(user => user.routerLink === `/coverage/users/${userId}`);
    });
  }
}

export function startUserListGallery() {
  return bootstrapApplication(UserListGalleryRoot, {providers:[provideRouter([
    {path:'user-list',component:UserListGallery},
    {path:'coverage/users/:userId',component:UserDetailsRoute}
  ]), importProvidersFrom(RpxTranslationModule.forRoot({baseUrl:'/translations',debounceTimeMs:20,validity:{days:1},testMode:false}))]});
}
