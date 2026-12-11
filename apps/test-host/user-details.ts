import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { UserDetailsModule, type User } from '@hmcts/rpx-xui-core-lib/ui/user-details';

@Component({selector:'core-test-host', imports:[UserDetailsModule], template:`<main>
  <h1>User details diagnostic</h1>
  <button type="button" (click)="pending()">Pending user</button>
  <button type="button" (click)="active()">Active user</button>
  <button type="button" (click)="showSuspendUserButton = !showSuspendUserButton">{{showSuspendUserButton ? 'Hide' : 'Show'}} suspend action</button>
  <button type="button" (click)="showEditLink = !showEditLink">{{showEditLink ? 'Disable' : 'Enable'}} edit link</button>
  <button type="button" (click)="toggleAccountActions()">Toggle account actions</button>
  <button type="button" (click)="showHelpLink = !showHelpLink">{{showHelpLink ? 'Disable' : 'Enable'}} help link</button>
  <xuilib-user-details [user]="user" [enabledAccessTypes]="enabledAccessTypes" [warningTitle]="warningTitle"
    [editPermissionRouterLink]="editPermissionRouterLink" [showEditLink]="showEditLink" [showHelpLink]="showHelpLink"
    [suspendHelpLink]="suspendHelpLink" [showSuspendUserButton]="showSuspendUserButton"
    (reinvite)="record('reinvite', $event)" (suspendUserEvent)="record('suspend', $event)" />
  <output data-testid="event">{{ event }}</output>
<output data-testid="suspend-events">{{ suspendEventsText }}</output>
<output data-testid="reinvite-events">{{ reinviteEventsText }}</output>
</main>`})
class UserDetailsGallery {
  user: User = this.userFixture();
  readonly enabledAccessTypes = new URLSearchParams(window.location.search).get('record') === 'source-parity' ? [] : ['Hearings access'];
  readonly warningTitle = 'Synthetic warning';
  readonly editPermissionRouterLink = '/user-details/edit';
  readonly suspendHelpLink = '/user-details/help';
  showEditLink = false;
  showHelpLink = false;
  showSuspendUserButton = true;
  event = '';
  suspendEvents: User[] = [];
  reinviteEvents: User[] = [];
  suspendEventsText = '[]';
  reinviteEventsText = '[]';
  private userFixture(): User {
    const record = new URLSearchParams(window.location.search).get('record');
    if (record === 'source-parity') return {
      fullName: 'Demo User 51', email: 'user51@example.test', status: 'Active',
      routerLink: '/coverage/users/user-51', routerLinkTitle: 'View Demo User 51',
      manageOrganisations: 'No', manageUsers: 'Yes', manageCases: 'Yes', roles: ['pui-caa'], resendInvite: false
    };
    if (record === 'first') return {
      fullName: 'Demo User 1', email: 'user1@example.test', status: 'Active',
      routerLink: '/coverage/users/user-1', routerLinkTitle: 'View Demo User 1',
      manageOrganisations: 'No', manageUsers: 'Yes', manageCases: 'Yes', roles: ['pui-caa'], resendInvite: false
    };
    if (record === 'selected') return {
      fullName: 'Demo User 51', email: 'user51@example.test', status: 'Active',
      routerLink: '/coverage/users/user-51', routerLinkTitle: 'View Demo User 51',
      manageOrganisations: 'No', manageUsers: 'Yes', manageCases: 'Yes', roles: ['pui-caa'], resendInvite: false
    };
    if (record === 'invited') return {
      fullName: 'Invited Demo User', email: 'invited@example.test', status: 'Pending', resendInvite: true
    };
    return { fullName: 'Synthetic User', email: 'user@example.invalid', manageOrganisations: 'Yes', manageUsers: 'Yes', manageCases: 'Yes', roles: ['pui-caa', 'pui-finance-manager'] };
  }
  pending() { this.user = { ...this.user, resendInvite: true }; }
  active() { this.user = { ...this.user, resendInvite: false }; }
  toggleAccountActions() {
    const show = !(this.showEditLink && this.showSuspendUserButton);
    this.showEditLink = show;
    this.showSuspendUserButton = show;
  }
  record(action: 'reinvite' | 'suspend', user: User) {
    this.event = `${action}:${user.email}`;
    if (action === 'suspend') {
      this.suspendEvents.push(user);
      this.suspendEventsText = JSON.stringify(this.suspendEvents);
    } else {
      this.reinviteEvents.push(user);
      this.reinviteEventsText = JSON.stringify(this.reinviteEvents);
    }
  }
}
export function startUserDetailsGallery() {
  return bootstrapApplication(UserDetailsGallery, { providers: [provideRouter([{path:'user-details', component:UserDetailsGallery}]), importProvidersFrom(RpxTranslationModule.forRoot({baseUrl:'/translations', debounceTimeMs:20, validity:{days:1}, testMode:false}))] });
}
