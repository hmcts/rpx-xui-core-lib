import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { distinctUntilChanged } from 'rxjs/operators';
import { SharedCase } from '@hmcts/rpx-xui-core-lib/case/sharing';
import { UserDetails } from '@hmcts/rpx-xui-core-lib/case/sharing';

@Injectable({
  providedIn: 'root'
})
export class CaseSharingStateService {

  private caseState: SharedCase[] = [];
  private readonly subject = new BehaviorSubject<SharedCase[]>(this.caseState);

  public get state() {
    return this.subject.asObservable().pipe(
      distinctUntilChanged()
    );
  }

  constructor() { }

  public setCases(cases: SharedCase[]): void {
    this.publish(cases.map(aCase => ({
      caseId: aCase.caseId,
      caseTitle: aCase.caseTitle,
      caseTypeId: aCase.caseTypeId,
      roles: aCase.roles,
      sharedWith: aCase.sharedWith,
      pendingShares: aCase.pendingShares,
      pendingUnshares: aCase.pendingUnshares
    })));
  }

  public getCases(): SharedCase[] {
    return this.caseState;
  }

  public requestShare(user: UserDetails): SharedCase[] {
    const oldSharedCases: SharedCase[] = this.caseState.slice();
    const newSharedCases: SharedCase[] = [];
    for (const sharedCase of oldSharedCases) {
      const newPendingShares = sharedCase.pendingShares?.slice() ?? [];
      const newPendingUnshares = sharedCase.pendingUnshares?.slice() ?? [];
      if (!this.userHasAccess(sharedCase, user)) {
        if (!newPendingShares.some(u => u.email === user.email)) {
          newPendingShares.push(user);
        }
      } else {
        for (let u = 0, ul = newPendingUnshares.length; u < ul; u++) {
          if (newPendingUnshares[u].email === user.email) {
            newPendingUnshares.splice(u, 1);
            break;
          }
        }
      }
      const newSharedCase = {
        ...sharedCase,
        pendingUnshares: newPendingUnshares,
        pendingShares: newPendingShares
      };
      newSharedCases.push(newSharedCase);
    }
    this.publish(newSharedCases);
    return newSharedCases;
  }

  public requestUnshare(user: UserDetails, caseId?: string): SharedCase[] {
    const newSharedCases: SharedCase[] = [];
    for (const sharedCase of this.caseState) {
      // If no caseId, then request unshare from all shared cases
      if (caseId === undefined || sharedCase.caseId === caseId) {
        let newPendingUnshares = sharedCase.pendingUnshares?.slice() ?? [];
        // If the user is pending shared access, just remove them from pendingShares
        let newPendingShares;
        let indexOfPreviouslyAddedUser = -1;
        if (sharedCase.pendingShares) {
          indexOfPreviouslyAddedUser = sharedCase.pendingShares.findIndex(u => u.idamId === user.idamId);
          if (indexOfPreviouslyAddedUser > -1) {
            newPendingShares = sharedCase.pendingShares.slice();
            newPendingShares.splice(indexOfPreviouslyAddedUser, 1);
          }
        }
        const assigned = sharedCase.sharedWith?.find(u => u.idamId === user.idamId);
        if (indexOfPreviouslyAddedUser === -1 && assigned) {
          // The bulk selector has one record per person, but roles and contact details belong to each case.
          const useCaseAssignment = caseId === undefined && typeof assigned.idamId === 'string' && assigned.idamId.trim().length > 0;
          const removal = useCaseAssignment ? assigned : user;
          const pendingIndex = useCaseAssignment
            ? newPendingUnshares.findIndex(u => u.idamId === assigned.idamId)
            : -1;
          if (pendingIndex !== -1) {
            newPendingUnshares[pendingIndex] = assigned;
            newPendingUnshares = newPendingUnshares.filter((u, index) => index === pendingIndex || u.idamId !== assigned.idamId);
          } else if (!newPendingUnshares.some(u => u.email === removal.email)) {
            newPendingUnshares.push(removal);
          }
        }
        const newSharedCase = {
          ...sharedCase,
          pendingUnshares: newPendingUnshares,
          ...(newPendingShares && {
            pendingShares: newPendingShares
          })
        };
        newSharedCases.push(newSharedCase);
      } else {
        newSharedCases.push(sharedCase);
      }
    }
    this.publish(newSharedCases);
    return newSharedCases;
  }

  public requestCancel(caseId: string, user: UserDetails): void {
    const newSharedCases: SharedCase[] = [];
    for (const sharedCase of this.caseState) {
      if (sharedCase.caseId === caseId) {
        const newPendingUnshares = sharedCase.pendingUnshares?.slice() ?? [];
        for (let iPendingUnshares = 0; iPendingUnshares < newPendingUnshares.length; iPendingUnshares++) {
          if (newPendingUnshares[iPendingUnshares].email === user.email) {
            newPendingUnshares.splice(iPendingUnshares, 1);
            break;
          }
        }
        const newPendingShares = sharedCase.pendingShares?.slice() ?? [];
        for (let iPendingShares = 0; iPendingShares < newPendingShares.length; iPendingShares++) {
          if (newPendingShares[iPendingShares].email === user.email) {
            newPendingShares.splice(iPendingShares, 1);
            break;
          }
        }
        const newSharedCase = {
          ...sharedCase,
          pendingUnshares: newPendingUnshares,
          pendingShares: newPendingShares
        };
        newSharedCases.push(newSharedCase);
      } else {
        newSharedCases.push(sharedCase);
      }
    }
    this.publish(newSharedCases);
    return;
  }

  public removeCase(caseId: string): void {
    if (this.caseState.length <= 1) {
      return;
    }
    const newState = this.caseState.filter(sharedCase => sharedCase.caseId !== caseId);
    if (newState.length !== this.caseState.length) {
      this.publish(newState);
    }
  }

  private publish(cases: SharedCase[]): void {
    this.caseState = cases;
    this.subject.next(this.caseState);
  }

  public userHasAccess(c: SharedCase, user: UserDetails): boolean {
    if (!c.sharedWith) {
      return false;
    }
    for (let i = 0, l = c.sharedWith.length; i < l; i++) {
      if (c.sharedWith[i].email === user.email) {
        return true;
      }
    }
    return false;
  }
}
