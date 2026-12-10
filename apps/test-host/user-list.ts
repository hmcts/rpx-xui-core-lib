import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { UserListModule } from '@hmcts/rpx-xui-core-lib/ui/user-list';
import type { User } from '@hmcts/rpx-xui-core-lib/ui/user-details';

@Component({ selector:'core-test-host', imports:[UserListModule], template:`<main><h1>User list diagnostic</h1>
<xuilib-user-list [users]="users" [currentPageNumber]="page" [pageTotalSize]="users.length" (pageChange)="recordPage($event)" (userClick)="selected = $event.fullName ?? ''" />
<output data-testid="page">{{page}}</output><output data-testid="selected">{{selected}}</output><output data-testid="page-events">{{pageEventsText}}</output></main>` })
class UserListGallery {
  readonly users: User[] = Array.from({length:new URLSearchParams(window.location.search).get('count') === '51' ? 51 : 55}, (_, index) => ({ fullName:`Synthetic User ${index + 1}`, email:`user${index + 1}@example.invalid`, status:'Active', ...(index === 1 ? { routerLink: '/user-list', routerLinkTitle: 'View user' } : {}) }));
  page = 1;
  selected = '';
  pageEvents: number[] = [];
  pageEventsText = '[]';

  recordPage(page: number) {
    this.page = page;
    this.pageEvents.push(page);
    this.pageEventsText = JSON.stringify(this.pageEvents);
  }
}
export function startUserListGallery() {
  return bootstrapApplication(UserListGallery, {providers:[provideRouter([{path:'user-list',component:UserListGallery}]), importProvidersFrom(RpxTranslationModule.forRoot({baseUrl:'/translations',debounceTimeMs:20,validity:{days:1},testMode:false}))]});
}
