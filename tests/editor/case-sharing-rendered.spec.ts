import { CommonModule } from '@angular/common';
import { Component, Input, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { Router, RouterModule } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { SharedCase, UserDetails } from '@hmcts/rpx-xui-core-lib/case/sharing';
import {
  SelectedCaseComponent,
  SelectedCaseConfirmComponent,
  SelectedCaseListComponent
} from '@hmcts/rpx-xui-core-lib/case/selected-case';
import {
  ShareCaseComponent,
  ShareCaseConfirmComponent,
  UserSelectComponent
} from '@hmcts/rpx-xui-core-lib/case/share-case';
import { HmctsErrorSummaryComponent } from '../../projects/core-lib/case/share-case/hmcts-error-summary.component';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslationPipe implements PipeTransform {
  transform(value: string): string { return value; }
}

@Component({
  selector: 'xuilib-gov-uk-error-message',
  template: '<span class="govuk-error-message">{{ errorMessage?.messages?.join(" ") }}</span>',
  standalone: false
})
class GovErrorMessageStubComponent {
  @Input() public config: unknown;
  @Input() public errorMessage: { messages?: string[] };
}

@Component({
  selector: 'test-share-case-host',
  template: `
    <xuilib-share-case
      [idPrefix]="'share-'"
      [shareCases$]="cases$"
      [users]="users"
      [showRemoveUsers]="showRemoveUsers"
      [removeUserFromCaseToggleOn]="true"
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
      imports: [CommonModule, ReactiveFormsModule, MatAutocompleteModule, NoopAnimationsModule, RouterModule.forRoot([])],
      declarations: [
        ShareCaseHostComponent,
        ShareCaseComponent,
        ShareCaseConfirmComponent,
        UserSelectComponent,
        SelectedCaseComponent,
        SelectedCaseListComponent,
        SelectedCaseConfirmComponent,
        HmctsErrorSummaryComponent,
        GovErrorMessageStubComponent,
        TranslationPipe
      ]
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
    document.title = originalTitle;
  });

  async function mount(cases: SharedCase[], users: UserDetails[] = [], showRemoveUsers = false): Promise<ShareCaseHostComponent> {
    fixture = TestBed.createComponent(ShareCaseHostComponent);
    fixture.componentInstance.cases$.next(cases);
    fixture.componentInstance.users = users;
    fixture.componentInstance.showRemoveUsers = showRemoveUsers;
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

  it('renders case access, rejects an unassigned removal, then adds a replacement through autocomplete', async () => {
    const existing = user('existing', 'Alex');
    const replacement = user('replacement', 'Bobby');
    const host = await mount([sharedCase('case-1', [existing])], [replacement]);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    expect(fixture.nativeElement.querySelector('#share-case-title-case-1')?.textContent).toContain('Case case-1');
    expect(fixture.nativeElement.querySelector('#share-user-full-name-0-case-1')?.textContent).toContain('Alex User');
    expect(fixture.nativeElement.querySelector('#share-access-info-has-users-case-1')).not.toBeNull();

    const remove = Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>)
      .find(anchor => anchor.textContent?.includes('Remove')) as HTMLAnchorElement;
    expect(remove).toBeTruthy();
    await userEvent.click(remove);
    await settle();
    expect(fixture.nativeElement.querySelector('.hmcts-badge--red')?.textContent).toContain('To be removed');

    await userEvent.click(fixture.nativeElement.querySelector('#share-btn-continue') as HTMLButtonElement);
    await settle();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('At least one person must be assigned to each case');
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#share-errorSummary'));
    expect(navigate).not.toHaveBeenCalled();

    const cancelRemoval = Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>)
      .find(anchor => anchor.textContent?.includes('Cancel')) as HTMLAnchorElement;
    await userEvent.click(cancelRemoval);
    await settle();
    expect(fixture.nativeElement.querySelector('.hmcts-badge--red')).toBeNull();
    expect(Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>)
      .some(anchor => anchor.textContent?.includes('Remove'))).toBe(true);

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
    const replacementRow = Array.from(fixture.nativeElement.querySelectorAll('tbody tr') as NodeListOf<HTMLTableRowElement>)
      .find(row => row.textContent?.includes('Bobby User'));
    expect(replacementRow?.querySelector('.hmcts-badge')?.textContent).toContain('To be added');
    await userEvent.click(fixture.nativeElement.querySelector('#share-btn-continue') as HTMLButtonElement);
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/confirm']);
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
    await userEvent.click(deselect);
    await settle();

    expect(host.unselected).toEqual([first]);
    expect(fixture.nativeElement.querySelectorAll('.govuk-accordion__section').length).toBe(2);
    expect(fixture.nativeElement.querySelector('#share-case-title-case-2')?.textContent).toContain('Case case-2');
    expect(fixture.nativeElement.querySelector('#share-case-title-case-1')).toBeNull();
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

  it('renders confirmation rows for pending shares and removals and hides the block without changes', async () => {
    const fixture = TestBed.createComponent(ShareCaseConfirmComponent);
    const case$ = new BehaviorSubject<SharedCase[]>([{
      ...sharedCase('case-confirm', [user('existing', 'Alex')]),
      pendingShares: [user('added', 'Bobby')],
      pendingUnshares: [user('removed', 'Casey')]
    }]);
    fixture.componentRef.setInput('shareCases$', case$);
    fixture.componentRef.setInput('changeLink', '/change');
    fixture.componentRef.setInput('completeLink', '/complete');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Case case-confirm');
    expect(fixture.nativeElement.textContent).toContain('Bobby User');
    expect(fixture.nativeElement.textContent).toContain('Casey User');
    expect(fixture.nativeElement.querySelectorAll('.hmcts-badge').length).toBe(2);
    expect(fixture.nativeElement.querySelector('a.change-link, .case-share-confirm__change-link')?.getAttribute('href')).toBe('/change');
    expect(fixture.nativeElement.querySelector('#share-case-nav button')?.textContent).toContain('Confirm');

    case$.next([sharedCase('case-confirm')]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#user-access-block-case-confirm')).toBeNull();
    expect(fixture.nativeElement.querySelector('#noCaseDisplay')).toBeNull();

    case$.next([]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#noCaseDisplay')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#share-case-nav button')).toBeNull();
    fixture.destroy();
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

  it('renders linked and unlinked error messages, then switches to a warning without a stale title', async () => {
    const target = document.createElement('input');
    target.id = 'summary-target';
    document.body.appendChild(target);
    const summaryFixture = TestBed.createComponent(HmctsErrorSummaryComponent);
    summaryFixture.componentRef.setInput('idPrefix', 'share-');
    summaryFixture.componentRef.setInput('header', 'There is a problem');
    summaryFixture.componentRef.setInput('errorMessages', [
      { id: 'summary-target', message: 'Correct the case title' },
      { id: 'missing-target', message: 'Check the case reference' }
    ]);
    summaryFixture.detectChanges();
    await summaryFixture.whenStable();
    summaryFixture.detectChanges();

    expect(summaryFixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('There is a problem');
    expect(summaryFixture.nativeElement.querySelector('a[href="#summary-target"]')?.textContent)
      .toContain('Correct the case title');
    expect(summaryFixture.nativeElement.querySelector('span')?.textContent).toContain('Check the case reference');
    expect(document.title).toBe(`Error: ${originalTitle}`);
    await userEvent.click(summaryFixture.nativeElement.querySelector('a[href="#summary-target"]') as HTMLAnchorElement);
    expect(document.activeElement).toBe(target);

    summaryFixture.componentRef.setInput('showWarningMessage', true);
    summaryFixture.componentRef.setInput('errorMessages', [{ id: 'summary-target', message: 'This action is not available' }]);
    summaryFixture.detectChanges();
    await summaryFixture.whenStable();
    summaryFixture.detectChanges();
    expect(summaryFixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(summaryFixture.nativeElement.querySelector('.hmcts-banner--warning')?.textContent)
      .toContain('This action is not available');
    expect(document.title).toBe(originalTitle);

    summaryFixture.componentRef.setInput('showWarningMessage', false);
    summaryFixture.componentRef.setInput('errorMessages', []);
    summaryFixture.detectChanges();
    await summaryFixture.whenStable();
    summaryFixture.detectChanges();
    expect(summaryFixture.nativeElement.querySelector('.hmcts-banner--warning')).toBeNull();
    expect(summaryFixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    summaryFixture.destroy();
    target.remove();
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
