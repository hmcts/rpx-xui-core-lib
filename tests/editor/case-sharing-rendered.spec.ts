import { CommonModule } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, firstValueFrom, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { SharedCase, UserDetails } from '@hmcts/rpx-xui-core-lib/case/sharing';
import { CaseSharingStateService } from '@hmcts/rpx-xui-core-lib/case/sharing-state';
import { SelectedCaseComponent, SelectedCaseModule } from '@hmcts/rpx-xui-core-lib/case/selected-case';
import { ShareCaseModule, ShareCaseComponent, ShareCaseConfirmComponent, UserSelectComponent } from '@hmcts/rpx-xui-core-lib/case/share-case';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';

// The composite journey exhausts its test budget under full-suite load despite passing quickly alone.
const caseSharingJourneyTimeoutMs = 45_000;

@Component({
  selector: 'test-share-case-host',
  template: `
    <xuilib-share-case
      [idPrefix]="'share-'"
      [shareCases$]="cases$"
      [users]="users"
      [showRemoveUsers]="showRemoveUsers"
      [removeUserFromCaseToggleOn]="removeUserFromCaseToggleOn"
      [confirmLink]="'/confirm'"
      [cancelLink]="'/cancel'"
      (synchronizeStore)="synchronize($event)"
      (unselect)="unselect($event)">
    </xuilib-share-case>
  `,
  standalone: false
})
class ShareCaseHostComponent {
  public cases$ = new BehaviorSubject<SharedCase[]>([]);
  public users: UserDetails[] = [];
  public showRemoveUsers = false;
  public removeUserFromCaseToggleOn = true;
  public unselected: SharedCase[] = [];
  public synchronizations: SharedCase[][] = [];

  synchronize(cases: SharedCase[]): void {
    this.synchronizations.push(cases);
    this.cases$.next(cases);
  }

  unselect(sharedCase: SharedCase): void {
    this.unselected.push(sharedCase);
    this.cases$.next(this.cases$.value.filter(item => item.caseId !== sharedCase.caseId));
  }
}

@Component({
  standalone: true,
  template: '<h1>{{ heading }}</h1>'
})
class CaseSharingDestinationComponent {
  readonly heading: string = inject(ActivatedRoute).snapshot.data['heading'];
}

const user = (idamId: string, firstName: string, email = `${idamId}@example.test`): UserDetails => ({
  idamId,
  firstName,
  lastName: 'User',
  email
});

const sharedCase = (caseId: string, sharedWith: UserDetails[] = []): SharedCase => ({
  caseId,
  caseTitle: `Case ${caseId}`,
  sharedWith,
  pendingShares: [],
  pendingUnshares: []
});

describe('case sharing rendered components', () => {
  let fixture: ComponentFixture<ShareCaseHostComponent>;
  let originalTitle: string;

  beforeEach(async () => {
    originalTitle = document.title;
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, MatAutocompleteModule, NoopAnimationsModule, RouterModule.forRoot([]), ShareCaseModule, SelectedCaseModule],
      declarations: [ShareCaseHostComponent],
      providers: [{ provide: RpxTranslationService, useValue: {
        getTranslation$: (value: string) => of(value),
        getTranslationWithReplacements$: (value: string) => of(value),
        getTranslationWithYesOrNo$: (value: string) => of(value)
      } }]
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
    document.title = originalTitle;
  });

  async function mount(
    cases: SharedCase[],
    users: UserDetails[] = [],
    showRemoveUsers = false,
    removeUserFromCaseToggleOn = true
  ): Promise<ShareCaseHostComponent> {
    fixture = TestBed.createComponent(ShareCaseHostComponent);
    fixture.componentInstance.cases$.next(cases);
    fixture.componentInstance.users = users;
    fixture.componentInstance.showRemoveUsers = showRemoveUsers;
    fixture.componentInstance.removeUserFromCaseToggleOn = removeUserFromCaseToggleOn;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('shows default help and hides removal controls', async () => {
    await mount([sharedCase('case-1')]);

    expect(fixture.nativeElement.querySelector('#share-add-user-hint')?.textContent)
      .toContain('Search by name or email address. You can share access with as many people as you need.');
    expect(fixture.nativeElement.querySelector('#share-btn-add-user')?.textContent).toContain('Add');
    expect(fixture.nativeElement.querySelector('#share-content-why-can-not-find-email')?.textContent)
      .toContain("Can't find an email address?");
    expect(fixture.nativeElement.querySelector('#share-content-reason-can-not-find-email')?.textContent)
      .toContain("If you can't find your colleague's email address, they will need to complete their registration. Contact your administrator for help.");
    expect(fixture.nativeElement.querySelector('.govuk-form-group label[for="share-remove-user-input"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('#share-remove-user-hint')).toBeNull();
    expect(fixture.nativeElement.querySelector('#share-remove-user-input')).toBeNull();
    expect(fixture.nativeElement.querySelector('#share-btn-remove-user')).toBeNull();
  });

  it('displays removal controls and guidance when enabled', async () => {
    await mount([sharedCase('case-1')], [], true);

    expect(fixture.nativeElement.querySelector('label[for="share-remove-user-input"]')?.textContent)
      .toContain('Remove a person from all cases');
    expect(fixture.nativeElement.querySelector('#share-remove-user-hint')?.textContent)
      .toContain('Select a person to remove them from all selected cases.');
    expect(fixture.nativeElement.querySelector('#share-remove-user-input')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#share-btn-remove-user')?.textContent).toContain('Remove');
  });

  it('renders case access, rejects an unassigned removal, then adds a replacement through autocomplete', async () => {
    const existing = user('existing', 'Alex');
    const replacement = user('replacement', 'Bobby');
    const host = await mount([sharedCase('case-1', [existing])], [replacement]);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    expect(fixture.nativeElement.querySelector('#share-case-title-case-1')?.textContent).toContain('Case case-1');
    expect(fixture.nativeElement.querySelector('#share-case-id-case-1')?.textContent?.trim()).toBe('case-1');
    expect(fixture.nativeElement.querySelector('#share-user-full-name-0-case-1')?.textContent).toContain('Alex User');
    expect(fixture.nativeElement.querySelector('#share-access-info-has-users-case-1')?.textContent?.trim())
      .toBe('Users from your organisation with access to this case.');
    expect(fixture.nativeElement.querySelector('#share-name-heading-case-1')?.textContent?.trim()).toBe('Name');
    expect(fixture.nativeElement.querySelector('#share-email-heading-case-1')?.textContent?.trim()).toBe('Email address');
    expect(fixture.nativeElement.querySelector('#share-action-heading-case-1')?.textContent?.trim()).toBe('Actions');
    expect(fixture.nativeElement.querySelector('#share-user-email-0-case-1')?.textContent?.trim()).toBe('existing@example.test');

    const existingRow = fixture.nativeElement.querySelector('#share-user-full-name-0-case-1')?.closest('tr') as HTMLTableRowElement;
    expect(existingRow.textContent).toContain('existing@example.test');
    const remove = Array.from(existingRow.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>)
      .find(anchor => anchor.textContent?.includes('Remove')) as HTMLAnchorElement;
    expect(remove).toBeTruthy();
    expect(remove.textContent?.replace(/\s+/g, ' ').trim()).toBe('Remove Alex User from case');
    await userEvent.click(remove);
    await settle();
    expect(existingRow.querySelector('.hmcts-badge--red')?.textContent).toContain('To be removed');
    expect(existingRow.cells[3].textContent?.trim()).toBe('To be removed');
    expect(existingRow.querySelectorAll('a')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('#share-access-info-has-users-case-1')).toBeNull();
    expect(existingRow.textContent).toContain('existing@example.test');
    expect(Array.from(existingRow.querySelectorAll('a')).some(anchor => anchor.textContent?.includes('Remove'))).toBe(false);
    expect(fixture.nativeElement.querySelector('#share-access-info-no-user-case-1')).not.toBeNull();

    await userEvent.click(fixture.nativeElement.querySelector('#share-btn-continue') as HTMLButtonElement);
    await settle();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('At least one person must be assigned to each case');
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#share-errorSummary'));
    expect(navigate).not.toHaveBeenCalled();

    const cancelRemoval = Array.from(existingRow.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>)
      .find(anchor => anchor.textContent?.includes('Cancel')) as HTMLAnchorElement;
    expect(cancelRemoval.textContent?.replace(/\s+/g, ' ').trim()).toBe('Cancel adding Alex User to case');
    await userEvent.click(cancelRemoval);
    await settle();
    expect(existingRow.querySelector('.hmcts-badge--red')).toBeNull();
    expect(fixture.nativeElement.querySelector('#share-access-info-has-users-case-1')).not.toBeNull();
    expect(Array.from(existingRow.querySelectorAll('a')).some(anchor => anchor.textContent?.includes('Remove'))).toBe(true);

    const removeAgain = Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>)
      .find(anchor => anchor.textContent?.includes('Remove')) as HTMLAnchorElement;
    await userEvent.click(removeAgain);
    await settle();

    const search = fixture.nativeElement.querySelector('#share-add-user-control') as HTMLInputElement;
    await userEvent.click(search);
    await userEvent.fill(search, 'Bobby');
    await expect.poll(() => document.querySelectorAll('mat-option').length).toBe(1);
    await userEvent.click(document.querySelector('mat-option') as HTMLElement);
    await settle();
    const add = fixture.nativeElement.querySelector('#share-btn-add-user') as HTMLButtonElement;
    expect(add.disabled).toBe(false);
    await userEvent.click(add);
    await settle();

    expect(host.synchronizations).toHaveLength(4);
    expect(host.synchronizations[0][0].pendingUnshares).toEqual([existing]);
    expect(host.synchronizations[1][0].pendingUnshares).toEqual([]);
    expect(host.synchronizations[2][0].pendingUnshares).toEqual([existing]);
    expect(host.synchronizations[3][0].pendingShares).toEqual([replacement]);
    expect(fixture.nativeElement.textContent).toContain('Bobby User');
    const rows = Array.from(fixture.nativeElement.querySelectorAll('tbody tr') as NodeListOf<HTMLTableRowElement>);
    const replacementRow = rows.find(row => row.textContent?.includes('Bobby User'));
    expect(rows.find(row => row.textContent?.includes('Alex User'))?.querySelector('a')?.textContent).toContain('Cancel');
    expect(replacementRow?.querySelector('a')?.textContent).toContain('Cancel');
    const selectedCase = fixture.debugElement.query(By.directive(SelectedCaseComponent)).componentInstance as SelectedCaseComponent;
    expect(await firstValueFrom(selectedCase.canCancel('case-1', existing))).toBe(true);
    expect(await firstValueFrom(selectedCase.canCancel('case-1', replacement))).toBe(true);
    expect(replacementRow?.cells[3].textContent?.trim()).toBe('To be added');
    expect(replacementRow?.querySelector('.hmcts-badge')?.textContent).toContain('To be added');
    await userEvent.click(fixture.nativeElement.querySelector('#share-btn-continue') as HTMLButtonElement);
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/confirm']);
  }, caseSharingJourneyTimeoutMs);

  it('respects the removal toggle for an assigned user while preserving access details', async () => {
    const existing = user('existing', 'Alex');
    const assigned = sharedCase('case-toggle-off', [existing]);
    const host = await mount([assigned], [], false, false);

    const row = fixture.nativeElement.querySelector('#share-user-full-name-0-case-toggle-off')?.closest('tr') as HTMLTableRowElement;
    expect(row.textContent).toContain('Alex User');
    expect(row.textContent).toContain('existing@example.test');
    expect(row.querySelectorAll('a')).toHaveLength(0);
    expect(fixture.nativeElement.querySelector('#share-access-info-has-users-case-toggle-off')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#share-access-info-no-user-case-toggle-off')).toBeNull();

    const other = user('other', 'Robin');
    host.cases$.next([{ ...assigned, pendingUnshares: [other] }]);
    await settle();
    const selected = fixture.debugElement.query(By.directive(SelectedCaseComponent)).componentInstance as SelectedCaseComponent;
    expect(await firstValueFrom(selected.isToBeRemoved(assigned.caseId, other))).toBe(true);
    expect(await firstValueFrom(selected.canRemove(assigned.caseId, other))).toBe(false);
    const section = fixture.nativeElement.querySelector('#share-govuk-accordion__section-case-toggle-off') as HTMLElement;
    expect(section.querySelectorAll('tbody a')).toHaveLength(0);

    fixture.destroy();
    await mount([{ ...assigned, pendingUnshares: [other] }], [], false, true);
    const enabledCase = fixture.debugElement.query(By.directive(SelectedCaseComponent)).componentInstance as SelectedCaseComponent;
    expect(await firstValueFrom(enabledCase.canRemove(assigned.caseId, existing))).toBe(true);
    const enabledSection = fixture.nativeElement.querySelector('#share-govuk-accordion__section-case-toggle-off') as HTMLElement;
    const links = enabledSection.querySelectorAll('tbody a');
    expect(links).toHaveLength(1);
    expect(links[0].textContent?.replace(/\s+/g, ' ').trim()).toBe('Remove Alex User from case');
  });

  it('cancels a pending share from its rendered case row', async () => {
    const pending = user('pending', 'Bobby');
    const host = await mount([{
      ...sharedCase('case-pending-share'),
      pendingShares: [pending]
    }]);

    const row = fixture.nativeElement.querySelector('#share-user-full-name-pendingShares-0-case-pending-share')?.closest('tr') as HTMLTableRowElement;
    expect(row.textContent).toContain('Bobby User');
    expect(row.textContent).toContain('To be added');
    const cancel = Array.from(row.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>)
      .find(anchor => anchor.textContent?.includes('Cancel')) as HTMLAnchorElement;
    expect(cancel).toBeTruthy();
    expect(cancel.textContent?.replace(/\s+/g, ' ').trim()).toBe('Cancel adding Bobby User to case');

    await userEvent.click(cancel);
    await settle();

    expect(host.synchronizations).toHaveLength(1);
    expect(host.synchronizations[0][0].pendingShares).toEqual([]);
    expect(fixture.nativeElement.querySelector('#share-access-info-no-user-case-pending-share')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#share-name-heading-case-pending-share')).toBeNull();
  });

  it('tracks selected-case users by their IDAM identity', async () => {
    const existing = user('idam-user-123', 'Alex');
    await mount([sharedCase('case-track-user', [existing])]);

    const selectedCase = fixture.debugElement.query(By.directive(SelectedCaseComponent)).componentInstance as SelectedCaseComponent;
    expect(selectedCase.trackByUserId(existing)).toBe('idam-user-123');
  });

  it('renders and removes a deselected case through the host state contract', async () => {
    const first = sharedCase('case-1', [user('alex', 'Alex')]);
    const second = sharedCase('case-2', [user('bobby', 'Bobby')]);
    const noAccess = sharedCase('case-3');
    const host = await mount([first, second, noAccess]);

    expect(fixture.nativeElement.querySelectorAll('.govuk-accordion__section').length).toBe(3);
    expect(fixture.nativeElement.querySelector('#share-access-info-no-user-case-3')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#share-access-info-has-users-case-3')).toBeNull();
    expect(fixture.nativeElement.querySelector('#share-name-heading-case-3')).toBeNull();
    const deselect = fixture.nativeElement.querySelector('#share-btn-deselect-case-case-1') as HTMLButtonElement;
    expect(deselect.textContent?.trim()).toBe('Deselect case');
    await userEvent.click(deselect);
    await settle();

    expect(host.unselected).toEqual([first]);
    expect(fixture.nativeElement.querySelectorAll('.govuk-accordion__section').length).toBe(2);
    expect(fixture.nativeElement.querySelector('#share-case-title-case-2')?.textContent).toContain('Case case-2');
    expect(fixture.nativeElement.querySelector('#share-case-title-case-1')).toBeNull();
  });

  it('renders an empty case list and keeps Add disabled with no cases after user selection', async () => {
    const host = await mount([], [user('sam', 'Sam')]);
    expect(fixture.nativeElement.querySelector('#share-noCaseDisplay')).not.toBeNull();

    host.cases$.next([sharedCase('case-late')]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#share-case-title-case-late')?.textContent).toContain('Case case-late');
    expect(fixture.nativeElement.querySelector('#share-noCaseDisplay')).toBeNull();

    host.cases$.next([]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#share-case-title-case-late')).toBeNull();
    expect(fixture.nativeElement.querySelector('#share-noCaseDisplay')).not.toBeNull();

    const add = fixture.nativeElement.querySelector('#share-btn-add-user') as HTMLButtonElement;
    expect(add.disabled).toBe(true);

    const search = fixture.nativeElement.querySelector('#share-add-user-control') as HTMLInputElement;
    await userEvent.click(search);
    await userEvent.fill(search, 'Sam');
    await expect.poll(() => document.querySelectorAll('mat-option').length).toBe(1);
    await userEvent.click(document.querySelector('mat-option') as HTMLElement);
    await settle();
    expect(add.disabled).toBe(true);
  });

  it('keeps same-first-name collaborators distinct in the rendered access table', async () => {
    const first = user('sam-first', 'Sam', 'first@example.test');
    const second = user('sam-second', 'Sam', 'second@example.test');
    await mount([{
      caseId: 'case-tied-names',
      caseTitle: 'Case with matching first names',
      sharedWith: [first],
      pendingShares: [second],
      pendingUnshares: []
    }]);

    const rows = Array.from(fixture.nativeElement.querySelectorAll('tbody tr') as NodeListOf<HTMLTableRowElement>);
    expect(rows).toHaveLength(2);
    expect(rows.map(row => row.querySelector('td:nth-child(2)')?.textContent?.trim()))
      .toEqual(['first@example.test', 'second@example.test']);
  });

  it('sorts shared and pending case users by first name and gives pending rows distinct ids', async () => {
    await mount([{
      ...sharedCase('case-sorted-users', [user('shared-charlie', 'Charlie'), user('shared-alice', 'alice')]),
      pendingShares: [user('pending-bob', 'bob'), user('pending-eve', 'eve')]
    }]);

    const rows = Array.from(fixture.nativeElement.querySelectorAll('tbody tr') as NodeListOf<HTMLTableRowElement>);
    expect(rows.map(row => row.cells[0].textContent?.trim())).toEqual(['alice User', 'bob User', 'Charlie User', 'eve User']);
    expect(rows.map(row => row.cells[0].id)).toEqual([
      'share-user-full-name-0-case-sorted-users',
      'share-user-full-name-pendingShares-1-case-sorted-users',
      'share-user-full-name-2-case-sorted-users',
      'share-user-full-name-pendingShares-3-case-sorted-users'
    ]);
    const selectedCase = fixture.debugElement.query(By.directive(SelectedCaseComponent)).componentInstance as SelectedCaseComponent;
    expect(selectedCase.userIdSetter(true, 4)).toBe('pendingShares-4');
    expect(selectedCase.userIdSetter(false, 4)).toBe('4');
  });

  it('renders confirmation rows for pending shares and removals and hides the block without changes', async () => {
    const fixture = TestBed.createComponent(ShareCaseConfirmComponent);
    const case$ = new BehaviorSubject<SharedCase[]>([]);
    fixture.componentRef.setInput('shareCases$', case$);
    fixture.componentRef.setInput('changeLink', '/change');
    fixture.componentRef.setInput('completeLink', '/complete');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#noCaseDisplay')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#share-case-nav button')).toBeNull();

    case$.next([{
      ...sharedCase('case-confirm', [user('existing', 'Alex')]),
      pendingShares: [user('added', 'Bobby')],
      pendingUnshares: [user('removed', 'Casey')]
    }]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#noCaseDisplay')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Case case-confirm');
    expect(fixture.nativeElement.textContent).toContain('Bobby User');
    expect(fixture.nativeElement.textContent).toContain('Casey User');
    expect(fixture.nativeElement.querySelectorAll('.hmcts-badge').length).toBe(2);
    const changeLink = fixture.nativeElement.querySelector('a.change-link, .case-share-confirm__change-link') as HTMLAnchorElement;
    expect(changeLink.getAttribute('href')).toBe('/change');
    await expect.element(changeLink).toHaveAccessibleName('Change selected case');
    expect(fixture.nativeElement.querySelector('#share-case-nav button')?.textContent).toContain('Confirm');

    case$.next([sharedCase('case-confirm')]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#user-access-block-case-confirm')).toBeNull();
    expect(fixture.nativeElement.querySelector('#noCaseDisplay')).toBeNull();

    case$.next([]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#noCaseDisplay')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#share-case-nav button')).toBeNull();
    fixture.destroy();
  });

  it('navigates from Change selected case to edit pending access without confirming it', async () => {
    TestBed.configureTestingModule({ providers: [provideLocationMocks()] });
    const changeLink = '/cases/case-share';
    const completeLink = '/cases/case-share-complete';
    const router = TestBed.inject(Router);
    router.resetConfig([
      { path: 'cases/case-share', component: CaseSharingDestinationComponent, data: { heading: 'Edit case access' } },
      { path: 'cases/case-share-complete', component: CaseSharingDestinationComponent, data: { heading: 'Case access complete' } }
    ]);
    const harness = await RouterTestingHarness.create();

    const removed = user('removed', 'Casey');
    const added = user('added', 'Bobby');
    const pendingCase = {
      ...sharedCase('case-edit-access', [removed]),
      pendingShares: [added],
      pendingUnshares: [removed]
    };
    const confirmation = TestBed.createComponent(ShareCaseConfirmComponent);
    confirmation.componentRef.setInput('shareCases$', new BehaviorSubject([pendingCase]));
    confirmation.componentRef.setInput('changeLink', changeLink);
    confirmation.componentRef.setInput('completeLink', completeLink);
    confirmation.detectChanges();
    await confirmation.whenStable();
    confirmation.detectChanges();

    const link = confirmation.nativeElement.querySelector('a.case-share-confirm__change-link') as HTMLAnchorElement;
    await expect.element(link).toHaveAccessibleName('Change selected case');
    expect(router.url).toBe('/');
    await userEvent.click(link);
    await expect.poll(() => router.url).not.toBe('/');
    expect(router.url).toBe(changeLink);
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Edit case access');

    const sharingState = confirmation.debugElement.injector.get(CaseSharingStateService);
    expect(sharingState.getCases()).toEqual([expect.objectContaining({
      caseId: 'case-edit-access',
      sharedWith: [removed],
      pendingShares: [added],
      pendingUnshares: [removed]
    })]);
  });

  it('shows a focused no-change error and does not navigate from the rendered page', async () => {
    await mount([sharedCase('case-unchanged', [user('existing', 'Alex')])]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    await userEvent.click(fixture.nativeElement.querySelector('#share-btn-continue') as HTMLButtonElement);
    await settle();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('You have not requested any changes to case sharing');
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#share-errorSummary'));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('selects an assigned person through the rendered remove-from-all-cases control', async () => {
    const existing = user('existing', 'Alex');
    await mount([sharedCase('case-1', [existing])], [], true);

    const sharePage = fixture.debugElement.query(By.directive(ShareCaseComponent)).componentInstance as ShareCaseComponent;
    const select = fixture.nativeElement.querySelector('#share-remove-user-input') as HTMLSelectElement;
    const option = Array.from(select.options).find(item => item.textContent?.includes(existing.email));
    expect(option).toBeTruthy();
    await userEvent.selectOptions(select, option!.value);
    await settle();

    expect(sharePage.selectedUserToRemove).toEqual(existing);
    await userEvent.click(fixture.nativeElement.querySelector('#share-btn-remove-user') as HTMLButtonElement);
    await settle();
    expect(fixture.nativeElement.querySelector('.hmcts-badge--red')?.textContent).toContain('To be removed');
  });


  it('releases the rendered share page subscription when its host is destroyed', async () => {
    const host = await mount([sharedCase('case-1')]);
    expect(host.cases$.observed).toBe(true);
    fixture.destroy();
    expect(host.cases$.observed).toBe(false);
    host.cases$.next([sharedCase('case-after-destroy')]);
    expect(host.cases$.observed).toBe(false);
  });

  it('filters the rendered user list when users arrive after the search starts and clears selection', async () => {
    const userFixture = TestBed.createComponent(UserSelectComponent);
    userFixture.componentRef.setInput('users', null);
    userFixture.detectChanges();
    const component = userFixture.componentInstance;
    const selected: UserDetails[] = [];
    const cleared: unknown[] = [];
    component.selected.subscribe(value => value ? selected.push(value) : cleared.push(value));

    const input = userFixture.nativeElement.querySelector('input') as HTMLInputElement;
    await userEvent.click(input);
    await userEvent.fill(input, 'sam@example.test');
    userFixture.detectChanges();
    await userFixture.whenStable();
    expect(document.querySelectorAll('mat-option').length).toBe(0);

    const matching = user('sam', 'Sam', 'sam@example.test');
    userFixture.componentRef.setInput('users', [matching]);
    userFixture.detectChanges();
    await userFixture.whenStable();
    await expect.poll(() => document.querySelectorAll('mat-option').length).toBe(1);
    await userEvent.click(document.querySelector('mat-option') as HTMLElement);
    userFixture.detectChanges();
    expect(selected).toEqual([matching]);
    expect(input.value).toContain('Sam User - sam@example.test');

    await userEvent.fill(input, 'User');
    userFixture.detectChanges();
    await userFixture.whenStable();
    await expect.poll(() => document.querySelectorAll('mat-option').length).toBe(1);
    expect(document.querySelector('mat-option')?.textContent).toContain('Sam User');

    await userEvent.clear(input);
    userFixture.detectChanges();
    await userFixture.whenStable();
    expect(document.querySelectorAll('mat-option').length).toBe(0);

    component.clear();
    userFixture.detectChanges();
    await userFixture.whenStable();
    userFixture.detectChanges();
    expect(cleared.at(-1)).toBeNull();
    expect(cleared.length).toBeGreaterThanOrEqual(2);
    expect(input.value).toBe('');
    userFixture.destroy();
  });
});
