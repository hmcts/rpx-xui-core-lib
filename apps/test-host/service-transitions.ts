import { AsyncPipe, JsonPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { type SharedCase, type UserDetails } from '@hmcts/rpx-xui-core-lib/case/sharing';
import { CaseSharingStateService } from '@hmcts/rpx-xui-core-lib/case/sharing-state';
import { CookieService } from '@hmcts/rpx-xui-core-lib/ui/cookie';
import { LoadingService } from '@hmcts/rpx-xui-core-lib/ui/loading-state';

const cookieName = 'commonlib-follow-up';
const currentUser: UserDetails = { idamId: 'follow-up-user', firstName: 'Existing', lastName: 'Recipient', email: 'follow-up@example.test' };
const newUser: UserDetails = { idamId: 'follow-up-share-user', firstName: 'New', lastName: 'Recipient', email: 'share-user@example.test' };
const cases: SharedCase[] = [{
  caseId: 'FOLLOW-001', caseTitle: 'Follow-up case', sharedWith: [currentUser], pendingShares: [], pendingUnshares: [],
}];

@Component({
  selector: 'core-test-host',
  imports: [AsyncPipe, JsonPipe],
  template: `<main>
    <h1>Cookie, loading and case-sharing state</h1>
    <button type="button" (click)="setCookie()">Set cookie</button>
    <button type="button" (click)="deleteCookie()">Delete cookie</button>
    <output data-testid="service-cookie-state">{{ cookieState() }}</output>
    <button type="button" (click)="registerLoading()">Register loading</button>
    <button type="button" (click)="unregisterLoading()">Unregister loading</button>
    <output data-testid="service-loading-count">{{ loadingTokens.length }}</output>
    <output data-testid="service-loading-state">{{ isLoading$ | async }}</output>
    <button type="button" (click)="setCases()">Set cases</button>
    <button type="button" (click)="requestShare()">Request share</button>
    <button type="button" (click)="requestUnshare()">Request unshare</button>
    <output data-testid="service-case-state">{{ caseState$ | async | json }}</output>
  </main>`,
})
class ServiceTransitionsGallery {
  private readonly cookieService = inject(CookieService);
  private readonly loadingService = inject(LoadingService);
  private readonly sharingService = inject(CaseSharingStateService);
  readonly loadingTokens: string[] = [];
  readonly cookieState = signal('empty');
  readonly isLoading$ = this.loadingService.isLoading;
  readonly caseState$ = this.sharingService.state;

  setCookie(): void {
    this.cookieService.setCookie(cookieName, 'present');
    this.cookieState.set(this.cookieService.getCookie(cookieName));
  }

  deleteCookie(): void {
    this.cookieService.deleteCookie(cookieName);
    this.cookieState.set(this.cookieService.checkCookie(cookieName) ? 'present' : 'deleted');
  }

  registerLoading(): void {
    this.loadingTokens.push(this.loadingService.register());
  }

  unregisterLoading(): void {
    const token = this.loadingTokens.shift();
    if (token) this.loadingService.unregister(token);
  }

  setCases(): void {
    this.sharingService.setCases(cases);
  }

  requestShare(): void {
    this.sharingService.requestShare(newUser);
  }

  requestUnshare(): void {
    this.sharingService.requestUnshare(currentUser);
  }
}

export function startServiceTransitionsGallery() {
  return bootstrapApplication(ServiceTransitionsGallery);
}
